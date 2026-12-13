import { buildActor, evaluatePermission } from "@repo/shared/authorization";
import type {
  AppActor,
  AppPermission,
  AppTargetedPermission,
  AppUntargetedPermission,
  AuthzDecision,
  PermissionTarget,
} from "@repo/shared/authorization";
import type { Context, MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";

import type { Env } from "@/lib/context";
import { logger } from "@/lib/logger";

const AUTHZ_GUARD: unique symbol = Symbol("authorizationGuard");
const PUBLIC_ACCESS_GUARD: unique symbol = Symbol("publicAccessGuard");

export type AuthorizationGuard = MiddlewareHandler<Env> & {
  readonly [AUTHZ_GUARD]: true;
};

export type PublicAccessGuard = MiddlewareHandler<Env> & {
  readonly [PUBLIC_ACCESS_GUARD]: true;
};

export const isAuthorizationGuard = (
  middleware: unknown
): middleware is AuthorizationGuard =>
  typeof middleware === "function" && Object.hasOwn(middleware, AUTHZ_GUARD);

export const isPublicAccessGuard = (
  middleware: unknown
): middleware is PublicAccessGuard =>
  typeof middleware === "function" &&
  Object.hasOwn(middleware, PUBLIC_ACCESS_GUARD);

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

const toHttpException = (
  decision: Extract<AuthzDecision, { allowed: false }>,
  permission: AppPermission,
  path: string
): HTTPException => {
  if (decision.reason === "UNAUTHENTICATED") {
    return new HTTPException(401, {
      cause: { code: "UNAUTHORIZED" },
      message: "Authentication required",
    });
  }

  if (decision.reason === "INACTIVE") {
    return new HTTPException(403, {
      cause: { code: "ACCOUNT_INACTIVE" },
      message: "Account is not active",
    });
  }

  if (decision.reason === "ERROR") {
    logger.error("Authorization policy evaluation failed", {
      cause:
        decision.cause instanceof Error
          ? { message: decision.cause.message, name: decision.cause.name }
          : String(decision.cause ?? "unknown"),
      path,
      permission,
    });

    return new HTTPException(500, {
      cause: { code: "AUTHORIZATION_ERROR" },
      message: "Authorization evaluation failed",
    });
  }

  return new HTTPException(403, {
    cause: { code: "FORBIDDEN" },
    message: "You do not have permission to perform this action",
  });
};

type TargetLoader<T> = (c: Context<Env>) => Promise<T> | T;

export function authorize(
  permission: AppUntargetedPermission
): AuthorizationGuard;
export function authorize<P extends AppTargetedPermission>(
  permission: P,
  loadTarget: TargetLoader<PermissionTarget<P>>
): AuthorizationGuard;
export function authorize(
  permission: AppPermission,
  loadTarget?: TargetLoader<unknown>
): AuthorizationGuard {
  const middleware: MiddlewareHandler<Env> = createMiddleware<Env>(
    async (c, next) => {
      const actor = resolveActor(c);

      if (!actor) {
        throw toHttpException(
          { allowed: false, reason: "UNAUTHENTICATED" },
          permission,
          c.req.path
        );
      }

      if (actor.status !== "active") {
        throw toHttpException(
          { allowed: false, reason: "INACTIVE" },
          permission,
          c.req.path
        );
      }

      let target: unknown;

      if (loadTarget) {
        try {
          target = await loadTarget(c);
        } catch (error) {
          if (error instanceof HTTPException) {
            throw error;
          }

          throw toHttpException(
            { allowed: false, cause: error, reason: "ERROR" },
            permission,
            c.req.path
          );
        }
      }

      const decision = evaluatePermission(actor, permission, target);

      if (!decision.allowed) {
        throw toHttpException(decision, permission, c.req.path);
      }

      return next();
    }
  );

  Object.defineProperty(middleware, AUTHZ_GUARD, { value: true });

  // SAFETY: AUTHZ_GUARD brand property was just attached above.
  return middleware as AuthorizationGuard;
}

const publicAccessMiddleware: MiddlewareHandler<Env> = createMiddleware<Env>(
  (_, next): Promise<void> => next()
);

Object.defineProperty(publicAccessMiddleware, PUBLIC_ACCESS_GUARD, {
  value: true,
});

// SAFETY: PUBLIC_ACCESS_GUARD brand property was just attached above.
export const isPublicAccess = publicAccessMiddleware as PublicAccessGuard;
