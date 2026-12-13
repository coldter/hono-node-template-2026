import { createMysqlBetterAuthAdapter } from "@repo/db/auth-adapter";
import { generateIdForModel } from "@repo/db/ids";
import {
  deleteSessionsByUser,
  getLatestSessionByUser,
  getUserNameByEmail,
} from "@repo/db/queries/auth";
import {
  sendEmail,
  TwoFactorOtpEmail,
  VerificationOtpEmail,
} from "@repo/email";
import { SYSTEM_ROLES } from "@repo/shared/roles";
import { betterAuth } from "better-auth";
import type { BetterAuthOptions } from "better-auth";
import { emailOTP } from "better-auth/plugins/email-otp";
import { openAPI } from "better-auth/plugins/open-api";
import { twoFactor } from "better-auth/plugins/two-factor";
import { z } from "zod";

import { db, withTransaction } from "@/db";
import { env } from "@/env";
import { resolveClientIpFromHeaders } from "@/lib/ip";
import { logger } from "@/lib/logger";
import { getRedis, isRedisEnabled } from "@/lib/redis";
import { loginSecurityPlugin } from "@/modules/auth/plugins/login-security";
import { createRedisRateLimitStorage } from "@/modules/auth/rate-limit-storage";
import { NOTIFICATION_TYPES } from "@/modules/notifications/constants";

import { RATE_LIMIT_CONFIG, TWO_FACTOR_CONFIG } from "./constants";
import { hashPassword, verifyPasswordHash } from "./helpers/argon2id";

const platformSchema = z.enum(["web", "mobile"]);

const SESSION_CONFIG = {
  expiresIn: 604_800,
  updateAge: 86_400,
} as const;

type Platform = z.infer<typeof platformSchema>;

const maskEmail = (email: string): string => {
  const atIndex = email.indexOf("@");

  if (atIndex <= 0) {
    return "***";
  }

  const localPart = email.slice(0, atIndex);
  const domain = email.slice(atIndex);

  return `${localPart.slice(0, 2)}***${domain}`;
};

const sanitizeHeaderText = (
  value: string | null | undefined,
  maxLength: number
): string | undefined => {
  if (!value) {
    return;
  }

  return value.replaceAll(/[\r\n<>]/gu, "").slice(0, maxLength);
};

interface EndpointContext {
  context?: {
    session?: {
      user?: { id?: string } | null;
    } | null;
  };
}

const MOBILE_PATTERNS = [
  /android/iu,
  /iphone/iu,
  /ipad/iu,
  /mobile/iu,
  /okhttp/iu,
  /dart/iu,
  /flutter/iu,
  /react-native/iu,
  /expo/iu,
];

const detectPlatform = (userAgent: string | null): Platform => {
  if (!userAgent) {
    return "web";
  }

  return MOBILE_PATTERNS.some((pattern) => pattern.test(userAgent))
    ? "mobile"
    : "web";
};

const endpointCtxSchema = z
  .object({
    context: z
      .object({
        session: z
          .object({
            user: z.object({ id: z.string() }).partial().optional(),
          })
          .partial()
          .optional(),
      })
      .partial()
      .optional(),
  })
  .loose();

const getSessionUserId = (
  ctx: EndpointContext | null | undefined
): string | undefined => {
  const parsed = endpointCtxSchema.safeParse(ctx);

  if (!parsed.success) {
    return;
  }

  return parsed.data.context?.session?.user?.id;
};

const queueNewDeviceNotification = async (params: {
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
  platform: Platform;
}): Promise<void> => {
  try {
    const { notificationDeliveryService } =
      await import("@/modules/notifications/delivery-service");

    const deviceDesc =
      params.platform === "mobile" ? "a mobile device" : "a web browser";

    await notificationDeliveryService.send({
      body: `A new sign-in was detected from ${deviceDesc}.`,
      props: {
        ipAddress: params.ipAddress,
        platform: params.platform,
        userAgent: params.userAgent,
      },
      subject: "New device sign-in",
      type: NOTIFICATION_TYPES.SECURITY_LOGIN_NEW_DEVICE,
      userId: params.userId,
    });
  } catch (error) {
    logger.warn("Failed to queue new-device notification", {
      error: error instanceof Error ? error.message : String(error),
      userId: params.userId,
    });
  }
};

const authConfig = {
  advanced: {
    cookies: {
      session_token: {
        attributes: {
          httpOnly: true,
        },
        name: "session_token_v1",
      },
    },
    database: {
      generateId: (options) => generateIdForModel(options.model),
    },
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
    },
    disableOriginCheck: false,
    ipAddress: {
      ipAddressHeaders: env.TRUST_PROXY ? ["x-forwarded-for", "x-real-ip"] : [],
    },
  },
  appName: env.APP_NAME,
  basePath: `${env.BASE_PATH || ""}/api/auth`,
  baseURL: env.BETTER_AUTH_URL,
  database: createMysqlBetterAuthAdapter(db),
  databaseHooks: {
    session: {
      create: {
        before: async (session, context) => {
          const userAgent = context?.headers?.get("user-agent") ?? null;

          const ipAddress = resolveClientIpFromHeaders(
            context?.headers,
            env.TRUST_PROXY
          );

          const platform = detectPlatform(userAgent);

          const previousSession = env.AUTH_SINGLE_SESSION
            ? await withTransaction(db, async (tx) => {
                const latest = await getLatestSessionByUser.run(tx, {
                  user_id: session.userId,
                });

                await deleteSessionsByUser.run(tx, {
                  user_id: session.userId,
                });

                return latest;
              })
            : await getLatestSessionByUser.run(db, {
                user_id: session.userId,
              });

          if (previousSession) {
            const isNewDevice =
              previousSession.userAgent !== userAgent ||
              previousSession.ipAddress !== ipAddress;

            if (isNewDevice) {
              void queueNewDeviceNotification({
                ipAddress,
                platform,
                userAgent,
                userId: session.userId,
              });
            }
          }

          return {
            data: {
              ...session,
              platform,
            },
          };
        },
      },
    },
    user: {
      create: {
        before: (user) => {
          const email = z.string().safeParse(user.email);

          return Promise.resolve({
            data: {
              ...user,
              email: email.success
                ? email.data.trim().toLowerCase()
                : user.email,
              failedLoginAttempts: 0,
              roleSlugs: [SYSTEM_ROLES.USER.slug],
              status: "active",
              twoFactorEnabled: false,
            },
          });
        },
      },
      update: {
        after: async (user, context) => {
          try {
            const { auditLogService } =
              await import("@/modules/audit-logs/service");

            const { AUDIT_EVENTS, TARGET_TYPES } =
              await import("@repo/shared/audit");

            const parsedUserId = z.string().safeParse(user?.id);

            if (!(parsedUserId.success && parsedUserId.data)) {
              return;
            }

            const userId = parsedUserId.data;
            const actorId = getSessionUserId(context) ?? userId;
            await auditLogService.create({
              actorId,
              actorType: "user",
              event: AUDIT_EVENTS.USER.UPDATED.event,
              targetId: userId,
              targetType: TARGET_TYPES.USER,
            });
          } catch (error) {
            logger.warn("Failed to audit profile update", {
              error: error instanceof Error ? error.message : String(error),
            });
          }
        },
      },
    },
  },

  emailAndPassword: {
    disableSignUp: !env.ENABLE_SIGNUP,
    enabled: true,
    password: {
      hash: (password: string) => hashPassword(password),
      verify: ({ hash, password }: { hash: string; password: string }) =>
        verifyPasswordHash(hash, password),
    },
    requireEmailVerification: true,
  },

  plugins: [
    loginSecurityPlugin(),

    emailOTP({
      expiresIn: TWO_FACTOR_CONFIG.emailOtpExpiresIn,
      otpLength: TWO_FACTOR_CONFIG.otpLength,
      sendVerificationOnSignUp: true,
      async sendVerificationOTP({ email, otp, type }) {
        const user = await getUserNameByEmail.run(db, { email });

        const typeLabels: Record<typeof type, string> = {
          "change-email": "email change",
          "email-verification": "email verification",
          "forget-password": "password reset",
          "sign-in": "sign-in",
        };

        const subjectByType: Record<typeof type, string> = {
          "change-email": "Confirm Email Change",
          "email-verification": "Verify Your Email",
          "forget-password": "Reset Your Password",
          "sign-in": "Sign In Verification",
        };

        logger.info(`Sending ${typeLabels[type]} OTP to ${maskEmail(email)}`);

        const templateType =
          type === "change-email" ? "email-verification" : type;

        const deliverEmail = async () => {
          try {
            await sendEmail({
              props: {
                expiresIn: `${Math.floor(TWO_FACTOR_CONFIG.emailOtpExpiresIn / 60)} minutes`,
                otp,
                type: templateType,
                userName: user?.name ?? "User",
              },
              subject: subjectByType[type],
              template: VerificationOtpEmail,
              to: email,
            });
          } catch (error) {
            logger.error("Failed to send verification OTP email", {
              email: maskEmail(email),
              error: error instanceof Error ? error.message : String(error),
              type,
            });
          }
        };

        void deliverEmail();
      },
    }),

    twoFactor({
      otpOptions: {
        period: TWO_FACTOR_CONFIG.twoFactorOtpPeriodMinutes,
        sendOTP({ user, otp }, ctx) {
          logger.info(`Sending 2FA OTP to ${maskEmail(user.email)}`);

          const ipAddress = sanitizeHeaderText(
            resolveClientIpFromHeaders(ctx?.headers, env.TRUST_PROXY),
            64
          );

          const userAgent = sanitizeHeaderText(
            ctx?.headers?.get("user-agent"),
            200
          );

          const deliverEmail = async () => {
            try {
              await sendEmail({
                props: {
                  expiresIn: `${TWO_FACTOR_CONFIG.twoFactorOtpPeriodMinutes} minutes`,
                  ipAddress,
                  otp,
                  userAgent,
                  userName: user.name,
                },
                subject: "Your Two-Factor Authentication Code",
                template: TwoFactorOtpEmail,
                to: user.email,
              });
            } catch (error) {
              logger.error("Failed to send 2FA OTP email", {
                email: maskEmail(user.email),
                error: error instanceof Error ? error.message : String(error),
                userId: user.id,
              });
            }
          };

          void deliverEmail();

          return Promise.resolve();
        },
      },

      skipVerificationOnEnable: true,
      twoFactorTable: "twoFactor",
    }),
    openAPI({
      disableDefaultReference: true,
    }),
  ],

  rateLimit: {
    customRules: {
      "/sign-in/email": {
        max: RATE_LIMIT_CONFIG.signIn.max,
        window: RATE_LIMIT_CONFIG.signIn.window,
      },
    },
    enabled: true,
    max: RATE_LIMIT_CONFIG.global.max,
    window: RATE_LIMIT_CONFIG.global.window,
    ...(isRedisEnabled()
      ? {
          customStorage: createRedisRateLimitStorage(
            getRedis,
            RATE_LIMIT_CONFIG.global.window
          ),
        }
      : { storage: "memory" as const }),
  },
  secret: env.BETTER_AUTH_SECRET,

  session: {
    additionalFields: {
      platform: {
        defaultValue: "web",
        input: false,
        required: false,
        type: [...platformSchema.options],
      },
    },
    cookieCache: {
      enabled: false,
    },
    expiresIn: SESSION_CONFIG.expiresIn,
    updateAge: SESSION_CONFIG.updateAge,
  },

  trustedOrigins: env.CORS_ORIGIN,

  user: {
    additionalFields: {
      deactivatedAt: {
        fieldName: "deactivatedAt",
        input: false,
        required: false,
        type: "date",
      },
      deactivatedBy: {
        fieldName: "deactivatedBy",
        input: false,
        required: false,
        type: "string",
      },
      deactivatedReason: {
        fieldName: "deactivatedReason",
        input: false,
        required: false,
        type: "string",
      },
      failedLoginAttempts: {
        defaultValue: 0,
        fieldName: "failedLoginAttempts",
        input: false,
        required: true,
        type: "number",
      },
      lockedUntil: {
        fieldName: "lockedUntil",
        input: false,
        required: false,
        type: "date",
      },
      roleSlugs: {
        defaultValue: [],
        fieldName: "roleSlugs",
        input: false,
        required: true,
        type: "string[]",
      },
      status: {
        defaultValue: "active",
        fieldName: "status",
        input: false,
        required: true,
        type: "string",
      },
    },
  },
} satisfies BetterAuthOptions;

export const auth = betterAuth(authConfig);
