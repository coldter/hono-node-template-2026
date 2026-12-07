import type { Context, Env, MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";

import type {
  ActionName,
  Actor,
  AnyPolicyMap,
  Authorizer,
  CanArgs,
  DeniedDecision,
  DenyReason,
  PolicyMap,
  ResourceName,
  TargetOf,
} from "./types";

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
  readonly action: string;
  readonly cause: unknown;
  readonly path: string;
  readonly resource: string;
}

export interface CreateAuthorizeOptions<
  TActor extends Actor,
  TEnv extends Env = Env,
> {
  readonly onDeny?: (
    decision: DeniedDecision,
    c: Context<TEnv>
  ) => HTTPException | Response | undefined;
  readonly onError?: (event: AuthorizationErrorEvent) => void;
  readonly resolveActor: (c: Context<TEnv>) => TActor | null | undefined;
}

export interface TargetLoadOptions<TTarget, TEnv extends Env = Env> {
  readonly load: (
    c: Context<TEnv>
  ) => TTarget | null | undefined | Promise<TTarget | null | undefined>;
}

export type AuthorizeArgs<
  TPolicies extends AnyPolicyMap,
  TResource extends ResourceName<TPolicies>,
  TAction extends ActionName<TPolicies, TResource>,
  TEnv extends Env = Env,
> = [TargetOf<TPolicies[TResource][TAction]>] extends [never]
  ? [resource: TResource, action: TAction]
  : [
      resource: TResource,
      action: TAction,
      options: TargetLoadOptions<TargetOf<TPolicies[TResource][TAction]>, TEnv>,
    ];

export type AuthorizeFunction<
  TPolicies extends AnyPolicyMap,
  TEnv extends Env = Env,
> = <
  TResource extends ResourceName<TPolicies>,
  TAction extends ActionName<TPolicies, TResource>,
>(
  ...args: AuthorizeArgs<TPolicies, TResource, TAction, TEnv>
) => AuthorizationGuard<TEnv>;

const HTTP_BY_REASON: Readonly<
  Record<
    DenyReason,
    { code: string; message: string; status: 401 | 403 | 404 | 500 }
  >
> = {
  DENIED: { code: "FORBIDDEN", message: "Forbidden", status: 403 },
  EVALUATION_ERROR: {
    code: "INTERNAL_SERVER_ERROR",
    message: "Internal Server Error",
    status: 500,
  },
  EXPLICIT_DENY: { code: "FORBIDDEN", message: "Forbidden", status: 403 },
  GLOBAL_DENY: { code: "FORBIDDEN", message: "Forbidden", status: 403 },
  RESOURCE_NOT_FOUND: { code: "NOT_FOUND", message: "Not Found", status: 404 },
  UNAUTHENTICATED: {
    code: "UNAUTHORIZED",
    message: "Unauthorized",
    status: 401,
  },
};

const NOT_FOUND_DECISION: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "RESOURCE_NOT_FOUND",
});

const defaultDenyException = (reason: DenyReason): HTTPException => {
  const { code, message, status } = HTTP_BY_REASON[reason];

  return new HTTPException(status, {
    cause: { code },
    message,
    res: Response.json({ error: { code, message } }, { status }),
  });
};

const toDenyThrow = <TActor extends Actor, TEnv extends Env>(
  decision: DeniedDecision,
  c: Context<TEnv>,
  meta: { action: string; resource: string },
  options: Pick<CreateAuthorizeOptions<TActor, TEnv>, "onDeny" | "onError">
): HTTPException => {
  if (decision.reason === "EVALUATION_ERROR") {
    options.onError?.({
      action: meta.action,
      cause: decision.cause,
      path: c.req.path,
      resource: meta.resource,
    });
  }

  const custom = options.onDeny?.(decision, c);

  if (custom instanceof HTTPException) {
    return custom;
  }

  if (custom instanceof Response) {
    const { status } = HTTP_BY_REASON[decision.reason];

    return new HTTPException(status, { res: custom });
  }

  return defaultDenyException(decision.reason);
};

export const createAuthorize = <
  TActor extends Actor,
  TPolicies extends PolicyMap<TActor>,
  TEnv extends Env = Env,
>(
  authorizer: Authorizer<TActor, TPolicies>,
  options: CreateAuthorizeOptions<TActor, TEnv>
): AuthorizeFunction<TPolicies, TEnv> => {
  const authorize = <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    ...args: AuthorizeArgs<TPolicies, TResource, TAction, TEnv>
  ): AuthorizationGuard<TEnv> => {
    const [resource, action] = args;
    const meta = { action, resource };

    // SAFETY: AuthorizeArgs supplies the 3rd tuple slot iff TargetOf<TPolicies[TResource][TAction]> is not never.
    const targetOptions = args[2] as
      | TargetLoadOptions<TargetOf<TPolicies[TResource][TAction]>, TEnv>
      | undefined;

    const middleware: MiddlewareHandler<TEnv> = targetOptions
      ? async (c, next) => {
          const actor = options.resolveActor(c);
          const precheck = authorizer.canAttempt(actor, resource, action);

          if (!precheck.allowed) {
            throw toDenyThrow(precheck, c, meta, options);
          }

          const target = await targetOptions.load(c);

          if (target === null || target === undefined) {
            throw toDenyThrow(NOT_FOUND_DECISION, c, meta, options);
          }

          // SAFETY: targetOptions.load returns TargetOf<TPolicies[TResource][TAction]>, matching CanArgs.
          const evalArgs = [resource, action, target] as CanArgs<
            TPolicies,
            TResource,
            TAction
          >;

          const decision = authorizer.evaluate(actor, ...evalArgs);

          if (!decision.allowed) {
            throw toDenyThrow(decision, c, meta, options);
          }

          // SAFETY: Hono's typed Context.set only knows declared Env keys; AUTHORIZED_TARGET_KEY is an internal private slot read via getAuthorizedTarget.
          (c as Context).set(AUTHORIZED_TARGET_KEY, target);

          return next();
        }
      : (c, next) => {
          const actor = options.resolveActor(c);

          // SAFETY: absence of targetOptions implies TargetOf<TPolicies[TResource][TAction]> is never.
          const evalArgs = [resource, action] as CanArgs<
            TPolicies,
            TResource,
            TAction
          >;

          const decision = authorizer.evaluate(actor, ...evalArgs);

          if (!decision.allowed) {
            throw toDenyThrow(decision, c, meta, options);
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
      "getAuthorizedTarget() called without a loaded target. Pass `{ load }` to authorize(...)."
    );
  }

  // SAFETY: caller requests the target stored by the route's authorize(..., { load }) middleware.
  return value as TTarget;
};
