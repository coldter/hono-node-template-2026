declare const TARGET_BRAND: unique symbol;

export interface Actor<TRole extends string = string> {
  readonly id: string;
  readonly roles: readonly TRole[];
}

export type RoleOf<TActor extends Actor> = TActor["roles"][number];

export type DenyReason =
  | "UNAUTHENTICATED"
  | "GLOBAL_DENY"
  | "EXPLICIT_DENY"
  | "DENIED"
  | "RESOURCE_NOT_FOUND"
  | "EVALUATION_ERROR";

export interface AllowedDecision {
  readonly allowed: true;
}

export interface DeniedDecision {
  readonly allowed: false;
  readonly cause?: unknown;
  readonly reason: DenyReason;
}

export type PolicyDecision = AllowedDecision | DeniedDecision;

export type ActorPredicate<TActor extends Actor> = (actor: TActor) => boolean;

export type TargetPredicate<TActor extends Actor, TTarget> = (
  actor: TActor,
  target: TTarget
) => boolean;

export type RoleRequirement<TRole extends string> = TRole | readonly TRole[];

export interface PolicyRule<TActor extends Actor = Actor, TTarget = never> {
  readonly [TARGET_BRAND]?: (target: TTarget) => void;
  readonly allow?: TargetPredicate<TActor, TTarget>;
  readonly authenticated?: boolean;
  readonly deny?: TargetPredicate<TActor, TTarget>;
  readonly hasTarget: boolean;
  readonly precheck?: ActorPredicate<TActor>;
  readonly role?: string;
  readonly roleSet?: ReadonlySet<string>;
}

export type PolicyEntry<TActor extends Actor> =
  | PolicyRule<TActor, never>
  | ActorPredicate<TActor>;

export type PolicyMap<TActor extends Actor> = Record<
  string,
  Record<string, PolicyEntry<TActor>>
>;

export interface AnyPolicyRule {
  readonly hasTarget: boolean;
}

export type AnyPolicyEntry = AnyPolicyRule | ((actor: never) => boolean);

export type AnyPolicyMap = Record<string, Record<string, AnyPolicyEntry>>;

export type ResourceName<TPolicies extends AnyPolicyMap> = keyof TPolicies &
  string;

export type ActionName<
  TPolicies extends AnyPolicyMap,
  TResource extends ResourceName<TPolicies>,
> = keyof TPolicies[TResource] & string;

export type TargetOf<TEntry> =
  TEntry extends PolicyRule<infer _TActor, infer TTarget> ? TTarget : never;

export type UntargetedActionName<
  TPolicies extends AnyPolicyMap,
  TResource extends ResourceName<TPolicies>,
> = {
  [TAction in ActionName<TPolicies, TResource>]: [
    TargetOf<TPolicies[TResource][TAction]>,
  ] extends [never]
    ? TAction
    : never;
}[ActionName<TPolicies, TResource>];

export type PermissionKey<TPolicies extends AnyPolicyMap> = {
  [TResource in ResourceName<TPolicies>]: `${TResource}:${ActionName<
    TPolicies,
    TResource
  >}`;
}[ResourceName<TPolicies>];

export type UntargetedPermissionKey<TPolicies extends AnyPolicyMap> = {
  [TResource in ResourceName<TPolicies>]: `${TResource}:${UntargetedActionName<
    TPolicies,
    TResource
  >}`;
}[ResourceName<TPolicies>];

export type CanArgs<
  TPolicies extends AnyPolicyMap,
  TResource extends ResourceName<TPolicies>,
  TAction extends ActionName<TPolicies, TResource>,
> = [TargetOf<TPolicies[TResource][TAction]>] extends [never]
  ? [resource: TResource, action: TAction]
  : [
      resource: TResource,
      action: TAction,
      target: TargetOf<TPolicies[TResource][TAction]>,
    ];

export type ActorRuleConfig<TActor extends Actor> =
  | {
      readonly allow?: ActorPredicate<TActor>;
      readonly deny?: ActorPredicate<TActor>;
      readonly roles: RoleRequirement<RoleOf<TActor>>;
    }
  | {
      readonly allow: ActorPredicate<TActor>;
      readonly deny?: ActorPredicate<TActor>;
      readonly roles?: RoleRequirement<RoleOf<TActor>>;
    };

export type TargetRuleConfig<TActor extends Actor, TTarget> =
  | {
      readonly allow?: TargetPredicate<TActor, TTarget>;
      readonly deny?: TargetPredicate<TActor, TTarget>;
      readonly precheck?: ActorPredicate<TActor>;
      readonly roles: RoleRequirement<RoleOf<TActor>>;
    }
  | {
      readonly allow: TargetPredicate<TActor, TTarget>;
      readonly deny?: TargetPredicate<TActor, TTarget>;
      readonly precheck?: ActorPredicate<TActor>;
      readonly roles?: RoleRequirement<RoleOf<TActor>>;
    };

export interface PolicyHelpers<TActor extends Actor> {
  readonly authenticated: () => PolicyRule<TActor, never>;
  readonly roles: (
    roles: RoleRequirement<RoleOf<TActor>>
  ) => PolicyRule<TActor, never>;
  readonly rule: (config: ActorRuleConfig<TActor>) => PolicyRule<TActor, never>;
  readonly target: <TTarget>(
    config: TargetRuleConfig<TActor, TTarget>
  ) => PolicyRule<TActor, TTarget>;
}

export interface AuthorizerConfig<
  TActor extends Actor,
  TPolicies extends PolicyMap<TActor>,
> {
  readonly globalDeny?:
    | ActorPredicate<TActor>
    | readonly ActorPredicate<TActor>[];
  readonly policies: (p: PolicyHelpers<TActor>) => TPolicies;
}

export interface BoundAuthorizer<TPolicies extends AnyPolicyMap> {
  readonly assertCan: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    ...args: CanArgs<TPolicies, TResource, TAction>
  ) => void;

  readonly can: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    ...args: CanArgs<TPolicies, TResource, TAction>
  ) => boolean;

  readonly canAttempt: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    resource: TResource,
    action: TAction
  ) => PolicyDecision;

  readonly canPermission: (
    permission: UntargetedPermissionKey<TPolicies>
  ) => boolean;

  readonly evaluate: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    ...args: CanArgs<TPolicies, TResource, TAction>
  ) => PolicyDecision;
}

export interface Authorizer<
  TActor extends Actor,
  TPolicies extends PolicyMap<TActor>,
> {
  readonly assertCan: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    actor: TActor | null | undefined,
    ...args: CanArgs<TPolicies, TResource, TAction>
  ) => void;

  readonly can: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    actor: TActor | null | undefined,
    ...args: CanArgs<TPolicies, TResource, TAction>
  ) => boolean;

  readonly canAttempt: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    actor: TActor | null | undefined,
    resource: TResource,
    action: TAction
  ) => PolicyDecision;

  readonly canPermission: (
    actor: TActor | null | undefined,
    permission: UntargetedPermissionKey<TPolicies>
  ) => boolean;

  readonly evaluate: <
    TResource extends ResourceName<TPolicies>,
    TAction extends ActionName<TPolicies, TResource>,
  >(
    actor: TActor | null | undefined,
    ...args: CanArgs<TPolicies, TResource, TAction>
  ) => PolicyDecision;

  readonly forActor: (
    actor: TActor | null | undefined
  ) => BoundAuthorizer<TPolicies>;

  readonly policies: TPolicies;
}
