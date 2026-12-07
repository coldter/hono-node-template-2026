import { AuthorizationError } from "./errors";
import type {
  ActionName,
  Actor,
  ActorPredicate,
  ActorRuleConfig,
  AllowedDecision,
  AnyPolicyMap,
  Authorizer,
  AuthorizerConfig,
  BoundAuthorizer,
  CanArgs,
  DeniedDecision,
  PolicyDecision,
  PolicyEntry,
  PolicyHelpers,
  PolicyMap,
  PolicyRule,
  ResourceName,
  RoleOf,
  RoleRequirement,
  TargetOf,
  TargetRuleConfig,
  UntargetedPermissionKey,
} from "./types";

const ALLOW: AllowedDecision = Object.freeze({ allowed: true });

const DENY_UNAUTHENTICATED: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "UNAUTHENTICATED",
});

const DENY_GLOBAL: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "GLOBAL_DENY",
});

const DENY_EXPLICIT: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "EXPLICIT_DENY",
});

const DENY_DEFAULT: DeniedDecision = Object.freeze({
  allowed: false,
  reason: "DENIED",
});

const evalError = (cause: unknown): DeniedDecision => ({
  allowed: false,
  cause,
  reason: "EVALUATION_ERROR",
});

interface CompiledRoles {
  readonly role?: string;
  readonly roleSet?: ReadonlySet<string>;
}

const isReadonlyArray = <T>(value: T | readonly T[]): value is readonly T[] =>
  Array.isArray(value);

const compileRoles = (
  roles: RoleRequirement<string> | undefined
): CompiledRoles => {
  if (roles === undefined) {
    return {};
  }

  if (!isReadonlyArray(roles)) {
    if (roles.length === 0) {
      throw new Error("Role requirement must not be an empty string.");
    }

    return { role: roles };
  }

  if (roles.length === 0) {
    throw new Error("Role requirement array must not be empty.");
  }

  if (roles.length === 1) {
    const [only] = roles;

    if (!only) {
      throw new Error("Role requirement must not be an empty string.");
    }

    return { role: only };
  }

  return { roleSet: new Set(roles) };
};

const normalizeGlobalDenies = <TActor extends Actor>(
  globalDeny:
    | ActorPredicate<TActor>
    | readonly ActorPredicate<TActor>[]
    | undefined
): readonly ActorPredicate<TActor>[] => {
  if (globalDeny === undefined) {
    return [];
  }

  return isReadonlyArray(globalDeny) ? globalDeny : [globalDeny];
};

const matchesRoles = (actor: Actor, rule: CompiledRoles): boolean => {
  if (rule.role !== undefined) {
    return actor.roles.includes(rule.role);
  }

  if (rule.roleSet !== undefined) {
    const { roleSet } = rule;

    return actor.roles.some((role) => roleSet.has(role));
  }

  return true;
};

type CompiledRule<TActor extends Actor> = PolicyRule<TActor, never>;

const isPolicyRule = <TActor extends Actor>(
  entry: PolicyEntry<TActor>
): entry is CompiledRule<TActor> => "hasTarget" in entry;

const toCompiledRule = <TActor extends Actor>(
  entry: PolicyEntry<TActor>
): CompiledRule<TActor> => {
  if (isPolicyRule(entry)) {
    return entry;
  }

  return {
    allow: entry,
    hasTarget: false,
  };
};

const checkGlobalDenies = <TActor extends Actor>(
  actor: TActor,
  globalDenies: readonly ActorPredicate<TActor>[]
): DeniedDecision | null => {
  for (const predicate of globalDenies) {
    try {
      if (predicate(actor)) {
        return DENY_GLOBAL;
      }
    } catch (error) {
      return evalError(error);
    }
  }

  return null;
};

const runActorPrechecks = <TActor extends Actor>(
  actor: TActor,
  rule: CompiledRule<TActor>
): DeniedDecision | null => {
  if (!matchesRoles(actor, rule)) {
    return DENY_DEFAULT;
  }

  if (rule.precheck) {
    try {
      if (!rule.precheck(actor)) {
        return DENY_DEFAULT;
      }
    } catch (error) {
      return evalError(error);
    }
  }

  return null;
};

const evaluateRule = <TActor extends Actor, TTarget>(
  actor: TActor,
  rule: CompiledRule<TActor>,
  target: TTarget
): PolicyDecision => {
  if (rule.hasTarget && target === undefined) {
    return DENY_DEFAULT;
  }

  const precheckDenied = runActorPrechecks(actor, rule);

  if (precheckDenied) {
    return precheckDenied;
  }

  // SAFETY: CanArgs guarantees `target` matches this rule's declared TTarget at every typed callsite.
  const typedTarget = target as never;

  if (rule.deny) {
    try {
      if (rule.deny(actor, typedTarget)) {
        return DENY_EXPLICIT;
      }
    } catch (error) {
      return evalError(error);
    }
  }

  if (rule.allow) {
    try {
      return rule.allow(actor, typedTarget) ? ALLOW : DENY_DEFAULT;
    } catch (error) {
      return evalError(error);
    }
  }

  if (
    rule.authenticated ||
    rule.role !== undefined ||
    rule.roleSet !== undefined
  ) {
    return ALLOW;
  }

  return DENY_DEFAULT;
};

const createPolicyHelpers = <
  TActor extends Actor,
>(): PolicyHelpers<TActor> => ({
  authenticated: () => ({
    authenticated: true,
    hasTarget: false,
  }),

  roles: (roles) => ({
    ...compileRoles(roles),
    hasTarget: false,
  }),

  rule: (config: ActorRuleConfig<TActor>) => ({
    ...compileRoles(config.roles),
    allow: config.allow,
    deny: config.deny,
    hasTarget: false,
  }),

  target: <TTarget>(config: TargetRuleConfig<TActor, TTarget>) => ({
    ...compileRoles(config.roles),
    allow: config.allow,
    deny: config.deny,
    hasTarget: true,
    precheck: config.precheck,
  }),
});

export const hasRole = <TActor extends Actor>(
  actor: TActor,
  role: RoleOf<TActor>
): boolean => actor.roles.includes(role);

export const hasAnyRole = <TActor extends Actor>(
  actor: TActor,
  roles: readonly RoleOf<TActor>[]
): boolean => roles.some((role) => actor.roles.includes(role));

export const hasAllRoles = <TActor extends Actor>(
  actor: TActor,
  roles: readonly RoleOf<TActor>[]
): boolean =>
  roles.length > 0 && roles.every((role) => actor.roles.includes(role));

const extractTarget = <
  TPolicies extends AnyPolicyMap,
  TResource extends ResourceName<TPolicies>,
  TAction extends ActionName<TPolicies, TResource>,
>(
  args: CanArgs<TPolicies, TResource, TAction>
): TargetOf<TPolicies[TResource][TAction]> | undefined =>
  // SAFETY: CanArgs places TTarget in index 2 when TargetOf is non-never and omits it otherwise.
  args[2] as TargetOf<TPolicies[TResource][TAction]> | undefined;

const createBlockedBoundAuthorizer = <
  TActor extends Actor,
  TPolicies extends PolicyMap<TActor>,
>(
  blockedDecision: DeniedDecision
): BoundAuthorizer<TPolicies> => ({
  assertCan: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    ...args: CanArgs<TPolicies, TResource, TAction>
  ): void => {
    const [resource, action] = args;

    throw new AuthorizationError(blockedDecision.reason, {
      action,
      cause: blockedDecision.cause,
      resource,
    });
  },
  can: () => false,
  canAttempt: () => blockedDecision,
  canPermission: () => false,
  evaluate: () => blockedDecision,
});

export const createAuthorizer =
  <TActor extends Actor>() =>
  <TPolicies extends PolicyMap<TActor>>(
    config: AuthorizerConfig<TActor, TPolicies>
  ): Authorizer<TActor, TPolicies> => {
    const globalDenies = normalizeGlobalDenies(config.globalDeny);
    const policies = config.policies(createPolicyHelpers<TActor>());

    const ruleIndex = new Map<string, Map<string, CompiledRule<TActor>>>();
    const permissionIndex = new Map<string, CompiledRule<TActor>>();

    for (const [resource, actions] of Object.entries(policies)) {
      const actionMap = new Map<string, CompiledRule<TActor>>();

      for (const [action, entry] of Object.entries(actions)) {
        const compiled = toCompiledRule(entry);

        actionMap.set(action, compiled);

        if (!compiled.hasTarget) {
          permissionIndex.set(`${resource}:${action}`, compiled);
        }
      }

      ruleIndex.set(resource, actionMap);
    }

    const evaluate = <
      TResource extends ResourceName<TPolicies>,
      TAction extends ActionName<TPolicies, TResource>,
    >(
      actor: TActor | null | undefined,
      ...args: CanArgs<TPolicies, TResource, TAction>
    ): PolicyDecision => {
      if (!actor) {
        return DENY_UNAUTHENTICATED;
      }

      const globalDenied = checkGlobalDenies(actor, globalDenies);

      if (globalDenied) {
        return globalDenied;
      }

      const [resource, action] = args;
      const target = extractTarget(args);
      const rule = ruleIndex.get(resource)?.get(action);

      return rule ? evaluateRule(actor, rule, target) : DENY_DEFAULT;
    };

    const canAttempt = <
      TResource extends ResourceName<TPolicies>,
      TAction extends ActionName<TPolicies, TResource>,
    >(
      actor: TActor | null | undefined,
      resource: TResource,
      action: TAction
    ): PolicyDecision => {
      if (!actor) {
        return DENY_UNAUTHENTICATED;
      }

      const globalDenied = checkGlobalDenies(actor, globalDenies);

      if (globalDenied) {
        return globalDenied;
      }

      const rule = ruleIndex.get(resource)?.get(action);

      if (!rule) {
        return DENY_DEFAULT;
      }

      return rule.hasTarget
        ? (runActorPrechecks(actor, rule) ?? ALLOW)
        : evaluateRule(actor, rule, undefined);
    };

    const can = <
      TResource extends ResourceName<TPolicies>,
      TAction extends ActionName<TPolicies, TResource>,
    >(
      actor: TActor | null | undefined,
      ...args: CanArgs<TPolicies, TResource, TAction>
    ): boolean => evaluate(actor, ...args).allowed;

    const canPermission = (
      actor: TActor | null | undefined,
      permission: UntargetedPermissionKey<TPolicies>
    ): boolean => {
      if (!actor) {
        return false;
      }

      if (checkGlobalDenies(actor, globalDenies)) {
        return false;
      }

      const rule = permissionIndex.get(permission);

      return rule ? evaluateRule(actor, rule, undefined).allowed : false;
    };

    const assertCan = <
      TResource extends ResourceName<TPolicies>,
      TAction extends ActionName<TPolicies, TResource>,
    >(
      actor: TActor | null | undefined,
      ...args: CanArgs<TPolicies, TResource, TAction>
    ): void => {
      const decision = evaluate(actor, ...args);

      if (!decision.allowed) {
        const [resource, action] = args;

        throw new AuthorizationError(decision.reason, {
          action,
          cause: decision.cause,
          resource,
        });
      }
    };

    const forActor = (
      actor: TActor | null | undefined
    ): BoundAuthorizer<TPolicies> => {
      const blockedDecision = actor
        ? checkGlobalDenies(actor, globalDenies)
        : DENY_UNAUTHENTICATED;

      if (blockedDecision) {
        return createBlockedBoundAuthorizer<TActor, TPolicies>(blockedDecision);
      }

      // SAFETY: blockedDecision already returned early when !actor, so actor is defined.
      const activeActor = actor as TActor;

      const boundEvaluate = <
        TResource extends ResourceName<TPolicies>,
        TAction extends ActionName<TPolicies, TResource>,
      >(
        ...args: CanArgs<TPolicies, TResource, TAction>
      ): PolicyDecision => {
        const [resource, action] = args;
        const target = extractTarget(args);
        const rule = ruleIndex.get(resource)?.get(action);

        return rule ? evaluateRule(activeActor, rule, target) : DENY_DEFAULT;
      };

      const boundCanAttempt = <
        TResource extends ResourceName<TPolicies>,
        TAction extends ActionName<TPolicies, TResource>,
      >(
        resource: TResource,
        action: TAction
      ): PolicyDecision => {
        const rule = ruleIndex.get(resource)?.get(action);

        if (!rule) {
          return DENY_DEFAULT;
        }

        return rule.hasTarget
          ? (runActorPrechecks(activeActor, rule) ?? ALLOW)
          : evaluateRule(activeActor, rule, undefined);
      };

      return {
        assertCan: (...args) => {
          const decision = boundEvaluate(...args);

          if (!decision.allowed) {
            const [resource, action] = args;

            throw new AuthorizationError(decision.reason, {
              action,
              cause: decision.cause,
              resource,
            });
          }
        },
        can: (...args) => boundEvaluate(...args).allowed,
        canAttempt: boundCanAttempt,
        canPermission: (permission) => {
          const rule = permissionIndex.get(permission);

          return rule
            ? evaluateRule(activeActor, rule, undefined).allowed
            : false;
        },
        evaluate: boundEvaluate,
      };
    };

    return {
      assertCan,
      can,
      canAttempt,
      canPermission,
      evaluate,
      forActor,
      policies,
    };
  };
