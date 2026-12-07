import { createAuthSchema, principalNotActive } from "@repo/authorization";
import type { Principal } from "@repo/authorization";

import { SYSTEM_ROLE_SLUG_VALUES } from "./roles";
import { isUserStatus } from "./users";
import type { UserStatus } from "./users";

export { SYSTEM_ROLE_SLUG_VALUES, SYSTEM_ROLES } from "./roles";

export const auth = createAuthSchema({
  globalPolicies: (p) => [
    p.deny("*").to("*").whereCondition(principalNotActive()),
  ],
  roles: ["admin", "user"],
  systemAdminRoles: ["admin"],
});

export type AuthorizationRole = (typeof auth)["roleValues"][number];

export interface AuthorizationAttributes {
  [attribute: string]: Principal["attributes"][string];
  status: UserStatus;
}

export type AuthorizationPrincipal = Principal<
  AuthorizationRole,
  AuthorizationAttributes
>;

export interface AuthorizationUserInput {
  id: string;
  roleSlugs?: string[] | null;
  status?: string;
}

export const isAuthorizationRole = (slug: string): slug is AuthorizationRole =>
  SYSTEM_ROLE_SLUG_VALUES.some((role) => role === slug);

export const buildAuthorizationPrincipal = (
  user: AuthorizationUserInput
): AuthorizationPrincipal => {
  const allSlugs = user.roleSlugs ?? [];
  const roles = allSlugs.filter(isAuthorizationRole);

  const requestedStatus = user.status;

  const status =
    requestedStatus !== undefined && isUserStatus(requestedStatus)
      ? requestedStatus
      : "deleted";

  return {
    attributes: { status },
    id: user.id,
    roles,
  };
};

export interface UserAuthorizationResource {
  id: string;
}

const usersAuthorization = auth.createResource<UserAuthorizationResource>()(
  "user",
  {
    actions: [
      "list",
      "view",
      "create",
      "update",
      "assign-roles",
      "delete",
      "deactivate",
      "activate",
      "unlock",
    ],
    policies: (p) => [
      p.allow("admin").to("*"),
      p.allow("user").to("view", "update").whereOwner(),
      p.deny("*").to("assign-roles").whereTargetIsSelf(),
      p.deny("*").to("delete").whereTargetIsSelf(),
      p.deny("*").to("deactivate").whereTargetIsSelf(),
    ],
    resolveOwner: (resource) => resource.id,
  }
);

const rolesAuthorization = auth.createResource<Record<string, never>>()(
  "role",
  {
    actions: ["list", "view", "update"],
    policies: (p) => [p.allow("admin").to("*"), p.allow("user").to("list")],
  }
);

const auditLogsAuthorization = auth.createResource<Record<string, never>>()(
  "audit-log",
  {
    actions: ["list", "view"],
    policies: (p) => [p.allow("admin").to("*")],
  }
);

const notificationsAuthorization = auth.createResource<Record<string, never>>()(
  "notification",
  {
    actions: [
      "list",
      "view",
      "mark-read",
      "mark-all-read",
      "get-preferences",
      "update-preferences",
      "list-push-tokens",
      "register-push-token",
      "delete-push-token",
      "get-unread-count",
    ],
    policies: (p) => [p.allow("admin").to("*"), p.allow("user").to("*")],
  }
);

export const authorization = auth.buildRegistry({
  "audit-log": auditLogsAuthorization,
  notification: notificationsAuthorization,
  role: rolesAuthorization,
  user: usersAuthorization,
});
