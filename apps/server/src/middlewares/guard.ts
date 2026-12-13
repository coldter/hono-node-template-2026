import { createAuthorize } from "@repo/authorization/hono";
import { authorization, buildActor } from "@repo/shared/authorization";
import type { AppActor } from "@repo/shared/authorization";
import type { Context, MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";

import type { Env } from "@/lib/context";
import { logger } from "@/lib/logger";

const resolveActor = (c: Context<Env>): AppActor | null => {
  const cached = c.get("actor");

  if (cached !== undefined) {
    return cached;
  }

  const user = c.get("user");
  const actor = user ? buildActor(user) : null;

  c.set("actor", actor);

  return actor;
};

export const authorize = createAuthorize(authorization, {
  onError: ({ cause, path, permission }) => {
    logger.error("Authorization policy evaluation failed", {
      cause:
        cause instanceof Error
          ? { message: cause.message, name: cause.name }
          : String(cause ?? "unknown"),
      path,
      permission,
    });
  },
  resolveActor,
});

const PUBLIC_ACCESS_GUARD: unique symbol = Symbol("publicAccessGuard");

export type PublicAccessGuard = MiddlewareHandler<Env> & {
  readonly [PUBLIC_ACCESS_GUARD]: true;
};

export const isPublicAccessGuard = (
  middleware: unknown
): middleware is PublicAccessGuard =>
  typeof middleware === "function" &&
  Object.hasOwn(middleware, PUBLIC_ACCESS_GUARD);

const publicAccessMiddleware: MiddlewareHandler<Env> = createMiddleware<Env>(
  (_, next): Promise<void> => next()
);

Object.defineProperty(publicAccessMiddleware, PUBLIC_ACCESS_GUARD, {
  value: true,
});

// SAFETY: PUBLIC_ACCESS_GUARD brand property was just attached above.
export const isPublicAccess = publicAccessMiddleware as PublicAccessGuard;
