import type { MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";

import type { Env } from "@/lib/context";

export const PUBLIC_ACCESS_GUARD: unique symbol = Symbol("publicAccessGuard");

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
