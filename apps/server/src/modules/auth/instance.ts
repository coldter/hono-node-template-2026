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
import { getRedis } from "@/lib/redis";
import { createRedisRateLimitStorage } from "@/modules/auth/rate-limit-storage";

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

  return `${email.slice(0, 2)}***${email.slice(atIndex)}`;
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

const notifyNewDeviceLogin = async (params: {
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
  platform: Platform;
}): Promise<void> => {
  try {
    const { notificationService } =
      await import("@/modules/notifications/service");

    const deviceDesc =
      params.platform === "mobile" ? "a mobile device" : "a web browser";

    await notificationService.send({
      body: `A new sign-in was detected from ${deviceDesc}.`,
      data: {
        ipAddress: params.ipAddress,
        platform: params.platform,
        userAgent: params.userAgent,
      },
      title: "New device sign-in",
      type: "security.new_device_login",
      userId: params.userId,
    });
  } catch (error) {
    logger.warn("Failed to send new-device notification", {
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
              void notifyNewDeviceLogin({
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
              roleSlugs: [SYSTEM_ROLES.USER.slug],
              status: "active",
              twoFactorEnabled: false,
            },
          });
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

        logger.info(
          `Sending ${typeLabels[type]} OTP to ${maskEmail(email)}`,
          env.NODE_ENV === "development" ? { otp } : undefined
        );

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
          logger.info(
            `Sending 2FA OTP to ${maskEmail(user.email)}`,
            env.NODE_ENV === "development" ? { otp } : undefined
          );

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
    customStorage: createRedisRateLimitStorage(
      getRedis,
      RATE_LIMIT_CONFIG.global.window
    ),
    enabled: true,
    max: RATE_LIMIT_CONFIG.global.max,
    window: RATE_LIMIT_CONFIG.global.window,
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
