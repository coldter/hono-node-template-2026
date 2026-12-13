export type DenyReason =
  | "UNAUTHENTICATED"
  | "INACTIVE"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "EVALUATION_ERROR";

export type PolicyDecision =
  | { readonly allowed: true }
  | {
      readonly allowed: false;
      readonly cause?: unknown;
      readonly reason: DenyReason;
    };

export type DeniedDecision = Extract<PolicyDecision, { allowed: false }>;

export class AuthorizationError extends Error {
  readonly permission: string;
  readonly reason: DenyReason;

  constructor(reason: DenyReason, permission: string, cause?: unknown) {
    super(
      `Authorization denied (${reason}) for ${permission}`,
      cause === undefined ? undefined : { cause }
    );
    this.name = "AuthorizationError";
    this.reason = reason;
    this.permission = permission;
  }
}

type PolicyFn<TActor, TTarget = never> = (
  actor: TActor,
  target: TTarget
) => boolean;

export type PolicyRecord<TActor> = Record<string, PolicyFn<TActor, never>>;

export type AnyPolicyRecord = Record<string, (...args: never[]) => boolean>;

export type PermissionName<TPolicies extends AnyPolicyRecord> =
  keyof TPolicies & string;

export type TargetOf<TFn> = TFn extends (...args: never[]) => boolean
  ? Parameters<TFn> extends [infer _Actor, infer TTarget]
    ? TTarget
    : never
  : never;

export type UntargetedPermission<TPolicies extends AnyPolicyRecord> = {
  [P in PermissionName<TPolicies>]: [TargetOf<TPolicies[P]>] extends [never]
    ? P
    : never;
}[PermissionName<TPolicies>];

export type CheckArgs<
  TPolicies extends AnyPolicyRecord,
  P extends PermissionName<TPolicies>,
> = [TargetOf<TPolicies[P]>] extends [never]
  ? [permission: P]
  : [permission: P, target: TargetOf<TPolicies[P]>];

interface AuthorizerConfig<TActor, TPolicies extends PolicyRecord<TActor>> {
  readonly isActive?: (actor: TActor) => boolean;
  readonly policies: TPolicies;
}

interface BoundAuthorizer<TPolicies extends AnyPolicyRecord> {
  readonly actorDecision: PolicyDecision;
  readonly assertCan: <P extends PermissionName<TPolicies>>(
    ...args: CheckArgs<TPolicies, P>
  ) => void;
  readonly can: <P extends PermissionName<TPolicies>>(
    ...args: CheckArgs<TPolicies, P>
  ) => boolean;
  readonly evaluate: <P extends PermissionName<TPolicies>>(
    ...args: CheckArgs<TPolicies, P>
  ) => PolicyDecision;
}

export interface Authorizer<TActor, TPolicies extends PolicyRecord<TActor>> {
  readonly assertCan: <P extends PermissionName<TPolicies>>(
    actor: TActor | null | undefined,
    ...args: CheckArgs<TPolicies, P>
  ) => void;
  readonly can: <P extends PermissionName<TPolicies>>(
    actor: TActor | null | undefined,
    ...args: CheckArgs<TPolicies, P>
  ) => boolean;
  readonly checkActor: (actor: TActor | null | undefined) => PolicyDecision;
  readonly evaluate: <P extends PermissionName<TPolicies>>(
    actor: TActor | null | undefined,
    ...args: CheckArgs<TPolicies, P>
  ) => PolicyDecision;
  readonly forActor: (
    actor: TActor | null | undefined
  ) => BoundAuthorizer<TPolicies>;
  readonly policies: TPolicies;
}

const ALLOW: PolicyDecision = Object.freeze({ allowed: true });

const DENY_UNAUTHENTICATED: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "UNAUTHENTICATED",
});

const DENY_INACTIVE: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "INACTIVE",
});

const DENY_FORBIDDEN: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "FORBIDDEN",
});

const evalError = (cause: unknown): DeniedDecision => ({
  allowed: false,
  cause,
  reason: "EVALUATION_ERROR",
});

const extractTarget = <
  TPolicies extends AnyPolicyRecord,
  P extends PermissionName<TPolicies>,
>(
  args: CheckArgs<TPolicies, P>
): TargetOf<TPolicies[P]> | undefined =>
  // SAFETY: CheckArgs places the target at index 1 iff TargetOf<TPolicies[P]> is not never.
  args[1] as TargetOf<TPolicies[P]> | undefined;

export const createAuthorizer = <
  TActor,
  TPolicies extends PolicyRecord<TActor>,
>(
  config: AuthorizerConfig<TActor, TPolicies>
): Authorizer<TActor, TPolicies> => {
  const policyIndex = new Map<string, PolicyFn<TActor, never>>(
    Object.entries(config.policies)
  );

  const checkActor = (actor: TActor | null | undefined): PolicyDecision => {
    if (!actor) {
      return DENY_UNAUTHENTICATED;
    }

    if (config.isActive) {
      try {
        if (!config.isActive(actor)) {
          return DENY_INACTIVE;
        }
      } catch (error) {
        return evalError(error);
      }
    }

    return ALLOW;
  };

  const runPolicy = <TTarget>(
    actor: TActor,
    permission: string,
    target: TTarget
  ): PolicyDecision => {
    const policy = policyIndex.get(permission);

    if (!policy) {
      return DENY_FORBIDDEN;
    }

    if (policy.length >= 2 && (target === undefined || target === null)) {
      return DENY_FORBIDDEN;
    }

    try {
      // SAFETY: CheckArgs guarantees `target` matches this policy's declared second parameter.
      return policy(actor, target as never) ? ALLOW : DENY_FORBIDDEN;
    } catch (error) {
      return evalError(error);
    }
  };

  const evaluate = <P extends PermissionName<TPolicies>>(
    actor: TActor | null | undefined,
    ...args: CheckArgs<TPolicies, P>
  ): PolicyDecision => {
    const actorDecision = checkActor(actor);

    if (!actorDecision.allowed) {
      return actorDecision;
    }

    const [permission] = args;

    // SAFETY: checkActor already returned early when !actor.
    return runPolicy(actor as TActor, permission, extractTarget(args));
  };

  const can = <P extends PermissionName<TPolicies>>(
    actor: TActor | null | undefined,
    ...args: CheckArgs<TPolicies, P>
  ): boolean => evaluate(actor, ...args).allowed;

  const assertCan = <P extends PermissionName<TPolicies>>(
    actor: TActor | null | undefined,
    ...args: CheckArgs<TPolicies, P>
  ): void => {
    const decision = evaluate(actor, ...args);

    if (!decision.allowed) {
      throw new AuthorizationError(decision.reason, args[0], decision.cause);
    }
  };

  const forActor = (
    actor: TActor | null | undefined
  ): BoundAuthorizer<TPolicies> => {
    const actorDecision = checkActor(actor);

    const boundEvaluate = <P extends PermissionName<TPolicies>>(
      ...args: CheckArgs<TPolicies, P>
    ): PolicyDecision => {
      if (!actorDecision.allowed) {
        return actorDecision;
      }

      // SAFETY: actorDecision.allowed is true only when actor is defined.
      return runPolicy(actor as TActor, args[0], extractTarget(args));
    };

    return {
      actorDecision,
      assertCan: (...args) => {
        const decision = boundEvaluate(...args);

        if (!decision.allowed) {
          throw new AuthorizationError(
            decision.reason,
            args[0],
            decision.cause
          );
        }
      },
      can: (...args) => boundEvaluate(...args).allowed,
      evaluate: boundEvaluate,
    };
  };

  return {
    assertCan,
    can,
    checkActor,
    evaluate,
    forActor,
    policies: config.policies,
  };
};
