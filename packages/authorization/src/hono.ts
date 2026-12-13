import type { Context, Env, MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";

import type {
  AnyPolicyRecord,
  Authorizer,
  CheckArgs,
  DeniedDecision,
  DenyReason,
  PermissionName,
  PolicyRecord,
  TargetOf,
} from "./index";

const AUTHORIZED_TARGET_KEY = "authorizedTarget";

export const AUTHORIZATION_GUARD: unique symbol = Symbol("authorizationGuard");

export type AuthorizationGuard<TEnv extends Env = Env> =
  MiddlewareHandler<TEnv> & {
    readonly [AUTHORIZATION_GUARD]: true;
  };

export const isAuthorizationGuard = (
  middleware: unknown
): middleware is AuthorizationGuard =>
  typeof middleware === "function" &&
  Object.hasOwn(middleware, AUTHORIZATION_GUARD);

export interface AuthorizationErrorEvent {
  readonly cause: unknown;
  readonly path: string;
  readonly permission: string;
}

interface CreateAuthorizeOptions<TActor, TEnv extends Env = Env> {
  readonly onError?: (event: AuthorizationErrorEvent) => void;
  readonly resolveActor: (c: Context<TEnv>) => TActor | null | undefined;
}

type TargetLoader<TTarget, TEnv extends Env = Env> = (
  c: Context<TEnv>
) => TTarget | null | undefined | Promise<TTarget | null | undefined>;

interface TargetLoadOptions<TActor, TTarget, TEnv extends Env = Env> {
  readonly load: TargetLoader<TTarget, TEnv>;
  readonly precheck?: (actor: TActor) => boolean;
}

type TargetInput<TActor, TTarget, TEnv extends Env = Env> =
  | TargetLoader<TTarget, TEnv>
  | TargetLoadOptions<TActor, TTarget, TEnv>;

type AuthorizeArgs<
  TActor,
  TPolicies extends AnyPolicyRecord,
  P extends PermissionName<TPolicies>,
  TEnv extends Env = Env,
> = [TargetOf<TPolicies[P]>] extends [never]
  ? [permission: P]
  : [permission: P, target: TargetInput<TActor, TargetOf<TPolicies[P]>, TEnv>];

type AuthorizeFunction<
  TActor,
  TPolicies extends AnyPolicyRecord,
  TEnv extends Env = Env,
> = <P extends PermissionName<TPolicies>>(
  ...args: AuthorizeArgs<TActor, TPolicies, P, TEnv>
) => AuthorizationGuard<TEnv>;

const HTTP_BY_REASON: Readonly<
  Record<
    DenyReason,
    { code: string; message: string; status: 401 | 403 | 404 | 500 }
  >
> = {
  EVALUATION_ERROR: {
    code: "INTERNAL_SERVER_ERROR",
    message: "Internal Server Error",
    status: 500,
  },
  FORBIDDEN: { code: "FORBIDDEN", message: "Forbidden", status: 403 },
  INACTIVE: { code: "FORBIDDEN", message: "Forbidden", status: 403 },
  NOT_FOUND: { code: "NOT_FOUND", message: "Not Found", status: 404 },
  UNAUTHENTICATED: {
    code: "UNAUTHORIZED",
    message: "Unauthorized",
    status: 401,
  },
};

const DENY_NOT_FOUND: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "NOT_FOUND",
});

const DENY_FORBIDDEN: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "FORBIDDEN",
});

const isLoadOptions = <TActor, TTarget, TEnv extends Env>(
  input: TargetInput<TActor, TTarget, TEnv>
): input is TargetLoadOptions<TActor, TTarget, TEnv> =>
  typeof input !== "function";

const toHttpException = (
  decision: DeniedDecision,
  permission: string,
  path: string,
  onError?: (event: AuthorizationErrorEvent) => void
): HTTPException => {
  if (decision.reason === "EVALUATION_ERROR") {
    onError?.({ cause: decision.cause, path, permission });
  }

  const { code, message, status } = HTTP_BY_REASON[decision.reason];

  return new HTTPException(status, {
    cause: { code },
    message,
    res: Response.json({ error: { code, message } }, { status }),
  });
};

export const createAuthorize = <
  TActor,
  TPolicies extends PolicyRecord<TActor>,
  TEnv extends Env = Env,
>(
  authorizer: Authorizer<TActor, TPolicies>,
  options: CreateAuthorizeOptions<TActor, TEnv>
): AuthorizeFunction<TActor, TPolicies, TEnv> => {
  const authorize = <P extends PermissionName<TPolicies>>(
    ...args: AuthorizeArgs<TActor, TPolicies, P, TEnv>
  ): AuthorizationGuard<TEnv> => {
    const [permission] = args;

    // SAFETY: AuthorizeArgs supplies index 1 iff TargetOf<TPolicies[P]> is not never.
    const targetInput = args[1] as
      | TargetInput<TActor, TargetOf<TPolicies[P]>, TEnv>
      | undefined;

    const middleware: MiddlewareHandler<TEnv> = targetInput
      ? async (c, next) => {
          const actor = options.resolveActor(c);
          const bound = authorizer.forActor(actor);

          if (!bound.actorDecision.allowed) {
            throw toHttpException(
              bound.actorDecision,
              permission,
              c.req.path,
              options.onError
            );
          }

          const { load, precheck } = isLoadOptions(targetInput)
            ? targetInput
            : { load: targetInput, precheck: undefined };

          if (precheck) {
            let precheckAllowed: boolean;

            try {
              precheckAllowed = precheck(actor as TActor);
            } catch (error) {
              throw toHttpException(
                { allowed: false, cause: error, reason: "EVALUATION_ERROR" },
                permission,
                c.req.path,
                options.onError
              );
            }

            if (!precheckAllowed) {
              throw toHttpException(
                DENY_FORBIDDEN,
                permission,
                c.req.path,
                options.onError
              );
            }
          }

          const target = await load(c);

          if (target === null || target === undefined) {
            throw toHttpException(
              DENY_NOT_FOUND,
              permission,
              c.req.path,
              options.onError
            );
          }

          const evalArgs = [permission, target] as CheckArgs<TPolicies, P>;
          const decision = bound.evaluate(...evalArgs);

          if (!decision.allowed) {
            throw toHttpException(
              decision,
              permission,
              c.req.path,
              options.onError
            );
          }

          // SAFETY: Hono's typed Context.set only knows declared Env keys; AUTHORIZED_TARGET_KEY is read via getAuthorizedTarget.
          (c as Context).set(AUTHORIZED_TARGET_KEY, target);

          return next();
        }
      : (c, next) => {
          const actor = options.resolveActor(c);

          // SAFETY: absence of targetInput implies TargetOf<TPolicies[P]> is never.
          const evalArgs = [permission] as CheckArgs<TPolicies, P>;
          const decision = authorizer.evaluate(actor, ...evalArgs);

          if (!decision.allowed) {
            throw toHttpException(
              decision,
              permission,
              c.req.path,
              options.onError
            );
          }

          return next();
        };

    Object.defineProperty(middleware, AUTHORIZATION_GUARD, { value: true });

    // SAFETY: AUTHORIZATION_GUARD brand property was just attached above.
    return middleware as AuthorizationGuard<TEnv>;
  };

  return authorize;
};

export const getAuthorizedTarget = <TTarget>(c: Context): TTarget => {
  const value: unknown = c.get(AUTHORIZED_TARGET_KEY);

  if (value === undefined || value === null) {
    throw new Error(
      "getAuthorizedTarget() called without a loaded target. Pass a loader to authorize(...)."
    );
  }

  // SAFETY: caller requests the target stored by the route's authorize(permission, load) middleware.
  return value as TTarget;
};
