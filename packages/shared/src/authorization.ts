import { createAuthorizer, hasRole } from "@repo/authorization";
import type {
  ActionName,
  Actor,
  PermissionKey,
  ResourceName,
  TargetOf,
  UntargetedPermissionKey,
} from "@repo/authorization";

import { isSystemRole, SYSTEM_ROLE_SLUG_VALUES, SYSTEM_ROLES } from "./roles";
import type { SystemRoleSlug } from "./roles";
import { isUserStatus } from "./users";
import type { UserStatus } from "./users";

export { isSystemRole, SYSTEM_ROLE_SLUG_VALUES, SYSTEM_ROLES } from "./roles";

export type { SystemRoleSlug } from "./roles";

export interface AppActor extends Actor<SystemRoleSlug> {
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

const isAdmin = (actor: AppActor) => hasRole(actor, SYSTEM_ROLES.ADMIN.slug);
const isSelf = (actor: AppActor, target: UserTarget) => target.id === actor.id;

export const authorization = createAuthorizer<AppActor>()({
  globalDeny: (actor) => actor.status !== "active",
  policies: (p) => ({
    "audit-log": {
      list: p.roles(SYSTEM_ROLES.ADMIN.slug),
    },
    notification: {
      manage: p.authenticated(),
      read: p.authenticated(),
    },
    role: {
      list: p.roles(SYSTEM_ROLE_SLUG_VALUES),
    },
    user: {
      activate: p.roles(SYSTEM_ROLES.ADMIN.slug),
      "assign-roles": p.target<UserTarget>({
        deny: isSelf,
        roles: SYSTEM_ROLES.ADMIN.slug,
      }),
      create: p.roles(SYSTEM_ROLES.ADMIN.slug),
      deactivate: p.target<UserTarget>({
        deny: isSelf,
        roles: SYSTEM_ROLES.ADMIN.slug,
      }),
      list: p.roles(SYSTEM_ROLES.ADMIN.slug),
      unlock: p.roles(SYSTEM_ROLES.ADMIN.slug),
      update: p.target<UserTarget>({
        allow: (actor, target) => isAdmin(actor) || isSelf(actor, target),
        roles: SYSTEM_ROLE_SLUG_VALUES,
      }),
      view: p.target<UserTarget>({
        allow: (actor, target) => isAdmin(actor) || isSelf(actor, target),
        roles: SYSTEM_ROLE_SLUG_VALUES,
      }),
    },
  }),
});

export type AppPolicies = typeof authorization.policies;

export type AppResource = ResourceName<AppPolicies>;

export type AppAction<R extends AppResource> = ActionName<AppPolicies, R>;

export type AppTarget<R extends AppResource, A extends AppAction<R>> = TargetOf<
  AppPolicies[R][A]
>;

export type AppPermission = PermissionKey<AppPolicies>;

export type AppUntargetedPermission = UntargetedPermissionKey<AppPolicies>;
