export {
  createAuthorizer,
  hasAllRoles,
  hasAnyRole,
  hasRole,
} from "./authorizer";

export { AuthorizationError } from "./errors";

export type { AuthorizationErrorContext } from "./errors";

export type {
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
  DenyReason,
  PermissionKey,
  PolicyDecision,
  PolicyEntry,
  PolicyHelpers,
  PolicyMap,
  PolicyRule,
  ResourceName,
  RoleOf,
  RoleRequirement,
  TargetOf,
  TargetPredicate,
  TargetRuleConfig,
  UntargetedActionName,
  UntargetedPermissionKey,
} from "./types";
