import { parseUtcTimestamp, toMysqlUtcDatetime } from "@repo/db/client";
import {
  getUserIdByEmail,
  getUserSecurityByEmail,
  recordFailedLogin,
  resetLoginFailuresByEmail,
} from "@repo/db/queries/auth";
import { unlockUser } from "@repo/db/queries/users";
import { userStatusSchema } from "@repo/shared/users";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { z } from "zod";

import { db } from "@/db";

import {
  calculateLockoutExpiry,
  isLockoutExpired,
  LOCKOUT_CONFIG,
} from "../constants";

type UserEmail = string;

const hookBodySchema = z.object({ email: z.string() });

interface HookCtxWithBody {
  body?: unknown;
}

const extractEmailFromHookBody = (ctx: HookCtxWithBody): UserEmail | null => {
  const parsed = hookBodySchema.safeParse(ctx.body);

  return parsed.success ? parsed.data.email.trim().toLowerCase() : null;
};

const AUTH_ERROR_CODES = {
  ACCOUNT_DELETED: "ACCOUNT_DELETED",
  ACCOUNT_INACTIVE: "ACCOUNT_INACTIVE",
  ACCOUNT_LOCKED: "ACCOUNT_LOCKED",
  ACCOUNT_UNAVAILABLE: "ACCOUNT_UNAVAILABLE",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
} as const;

const BETTER_AUTH_CREDENTIALS_FAILURE_CODE = "INVALID_EMAIL_OR_PASSWORD";

const credentialFailureBodySchema = z.object({
  code: z.literal(BETTER_AUTH_CREDENTIALS_FAILURE_CODE),
});

export const isCredentialFailure = (
  returned: unknown
): returned is APIError => {
  if (!(returned instanceof APIError) || returned.status !== "UNAUTHORIZED") {
    return false;
  }

  return credentialFailureBodySchema.safeParse(returned.body).success;
};

export const loginSecurityPlugin = () =>
  ({
    hooks: {
      after: [
        {
          handler: createAuthMiddleware(async (ctx) => {
            const email = extractEmailFromHookBody(ctx);

            if (!email) {
              return;
            }

            const { returned } = ctx.context;

            if (!isCredentialFailure(returned)) {
              if (returned instanceof APIError) {
                return;
              }

              await resetLoginFailuresByEmail.run(db, { email });

              return;
            }

            const user = await getUserSecurityByEmail.run(db, { email });

            if (!user) {
              return;
            }

            const newFailedAttempts = user.failedLoginAttempts + 1;

            const shouldLock =
              newFailedAttempts >= LOCKOUT_CONFIG.maxFailedAttempts;

            await recordFailedLogin.run(db, {
              failed_login_attempts: newFailedAttempts,
              id: user.id,
              locked_until: shouldLock
                ? toMysqlUtcDatetime(calculateLockoutExpiry())
                : null,
              status: shouldLock ? "locked" : null,
            });

            if (shouldLock) {
              throw new APIError("TOO_MANY_REQUESTS", {
                code: AUTH_ERROR_CODES.ACCOUNT_LOCKED,
                message: `Account locked after ${LOCKOUT_CONFIG.maxFailedAttempts} failed attempts. Try again in ${LOCKOUT_CONFIG.lockoutDurationMinutes} minutes.`,
              });
            }

            const remainingAttempts =
              LOCKOUT_CONFIG.maxFailedAttempts - newFailedAttempts;

            throw new APIError("UNAUTHORIZED", {
              code: AUTH_ERROR_CODES.INVALID_CREDENTIALS,
              message: `Invalid credentials. ${remainingAttempts} attempt(s) remaining.`,
              remainingAttempts,
            });
          }),
          matcher: (context) => context.path === "/sign-in/email",
        },
      ],
      before: [
        {
          handler: createAuthMiddleware(async (ctx) => {
            const email = extractEmailFromHookBody(ctx);

            if (!email) {
              return;
            }

            const existingUser = await getUserIdByEmail.run(db, { email });

            if (existingUser) {
              throw new APIError("BAD_REQUEST", {
                message:
                  "A user with this email already exists. Please sign in instead.",
              });
            }
          }),
          matcher: (context) => context.path === "/sign-up/email",
        },
        {
          handler: createAuthMiddleware(async (ctx) => {
            const email = extractEmailFromHookBody(ctx);

            if (!email) {
              return;
            }

            const user = await getUserSecurityByEmail.run(db, { email });

            if (!user) {
              return;
            }

            const statusResult = userStatusSchema.safeParse(user.status);

            if (!statusResult.success) {
              throw new APIError("FORBIDDEN", {
                code: AUTH_ERROR_CODES.ACCOUNT_UNAVAILABLE,
                message: "This account is unavailable. Please contact support.",
              });
            }

            const status = statusResult.data;

            if (status === "deleted") {
              throw new APIError("FORBIDDEN", {
                code: AUTH_ERROR_CODES.ACCOUNT_DELETED,
                message: "This account has been deleted",
              });
            }

            if (status === "inactive") {
              throw new APIError("FORBIDDEN", {
                code: AUTH_ERROR_CODES.ACCOUNT_INACTIVE,
                message:
                  "This account has been deactivated. Please contact support.",
              });
            }

            if (status === "locked") {
              if (!isLockoutExpired(user.lockedUntil)) {
                const remainingMinutes = user.lockedUntil
                  ? Math.ceil(
                      (parseUtcTimestamp(user.lockedUntil) - Date.now()) /
                        60_000
                    )
                  : LOCKOUT_CONFIG.lockoutDurationMinutes;

                throw new APIError("TOO_MANY_REQUESTS", {
                  code: AUTH_ERROR_CODES.ACCOUNT_LOCKED,
                  message: `Account is locked. Please try again in ${remainingMinutes} minute(s) or reset your password.`,
                });
              }

              await unlockUser.run(db, { id: user.id });
            }
          }),
          matcher: (context) => context.path === "/sign-in/email",
        },
      ],
    },
    id: "login-security",
  }) satisfies BetterAuthPlugin;
