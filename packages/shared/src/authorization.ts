import { createAuthorizer } from "@repo/authorization";
import type {
  PermissionName,
  TargetOf,
  UntargetedPermission,
} from "@repo/authorization";

import { isSystemRole, SYSTEM_ROLES } from "./roles";
import type { SystemRoleSlug } from "./roles";
import { isUserStatus } from "./users";
import type { UserStatus } from "./users";

export { isSystemRole, SYSTEM_ROLE_SLUG_VALUES, SYSTEM_ROLES } from "./roles";

export type { SystemRoleSlug } from "./roles";

export interface AppActor {
  readonly id: string;
  readonly roles: readonly SystemRoleSlug[];
  readonly status: UserStatus;
}

export interface ActorInput {
  readonly id: string;
  readonly roleSlugs?: readonly string[] | null;
  readonly status?: string | null;
}

export const buildActor = (input: ActorInput): AppActor => {
  const roles = (input.roleSlugs ?? []).filter(isSystemRole);

  const status =
    input.status !== undefined &&
    input.status !== null &&
    isUserStatus(input.status)
      ? input.status
      : "deleted";

  return {
    id: input.id,
    roles,
    status,
  };
};

export interface UserTarget {
  readonly id: string;
}

const isAdmin = (actor: AppActor) =>
  actor.roles.includes(SYSTEM_ROLES.ADMIN.slug);

const hasAnyRole = (actor: AppActor) => actor.roles.length > 0;
const isSelf = (actor: AppActor, target: UserTarget) => target.id === actor.id;

export const authorization = createAuthorizer({
  isActive: (actor: AppActor) => actor.status === "active",
  policies: {
    "audit-log:list": isAdmin,
    "notification:manage": () => true,
    "notification:read": () => true,
    "role:list": hasAnyRole,
    "user:activate": isAdmin,
    "user:assign-roles": (actor: AppActor, target: UserTarget) =>
      isAdmin(actor) && !isSelf(actor, target),
    "user:create": isAdmin,
    "user:deactivate": (actor: AppActor, target: UserTarget) =>
      isAdmin(actor) && !isSelf(actor, target),
    "user:list": isAdmin,
    "user:unlock": isAdmin,
    "user:update": (actor: AppActor, target: UserTarget) =>
      hasAnyRole(actor) && (isAdmin(actor) || isSelf(actor, target)),
    "user:view": (actor: AppActor, target: UserTarget) =>
      hasAnyRole(actor) && (isAdmin(actor) || isSelf(actor, target)),
  },
});

export type AppPolicies = typeof authorization.policies;

export type AppPermission = PermissionName<AppPolicies>;

export type AppUntargetedPermission = UntargetedPermission<AppPolicies>;

export type AppTarget<P extends AppPermission> = TargetOf<AppPolicies[P]>;
