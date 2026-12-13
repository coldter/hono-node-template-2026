import { isSystemRole, SYSTEM_ROLES } from "./roles";
import type { SystemRoleSlug } from "./roles";
import { isUserStatus } from "./users";
import type { UserStatus } from "./users";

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

export const buildActor = (input: ActorInput): AppActor => ({
  id: input.id,
  roles: (input.roleSlugs ?? []).filter(isSystemRole),
  status: input.status && isUserStatus(input.status) ? input.status : "deleted",
});

export const isAdmin = (actor: AppActor): boolean =>
  actor.roles.includes(SYSTEM_ROLES.ADMIN.slug);

// Add app permissions here.
// Untargeted rules take `(actor)` and targeted rules take `(actor, target)`.
export const POLICIES = {
  "account:read": (_actor: AppActor) => true,
  "admin:access": (actor: AppActor) => isAdmin(actor),
  "notification:manage": (_actor: AppActor) => true,
  "notification:read": (_actor: AppActor) => true,
} as const;

export type AppPermission = keyof typeof POLICIES;

type PolicyFn<P extends AppPermission> = (typeof POLICIES)[P];

export type PermissionTarget<P extends AppPermission> =
  Parameters<PolicyFn<P>> extends [AppActor, infer T] ? T : never;

export type AppUntargetedPermission = {
  [P in AppPermission]: PermissionTarget<P> extends never ? P : never;
}[AppPermission];

export type AppTargetedPermission = Exclude<
  AppPermission,
  AppUntargetedPermission
>;

export type AuthzDecision =
  | { readonly allowed: true }
  | {
      readonly allowed: false;
      readonly cause?: unknown;
      readonly reason: "UNAUTHENTICATED" | "INACTIVE" | "FORBIDDEN" | "ERROR";
    };

type AnyPolicy = (actor: AppActor, target?: never) => boolean;

export const evaluatePolicy = (
  actor: AppActor | null | undefined,
  policy: (actor: AppActor, target?: unknown) => boolean,
  target?: unknown
): AuthzDecision => {
  if (!actor) {
    return { allowed: false, reason: "UNAUTHENTICATED" };
  }

  if (actor.status !== "active") {
    return { allowed: false, reason: "INACTIVE" };
  }

  if (policy.length >= 2 && target === undefined) {
    return { allowed: false, reason: "FORBIDDEN" };
  }

  try {
    return policy(actor, target)
      ? { allowed: true }
      : { allowed: false, reason: "FORBIDDEN" };
  } catch (error) {
    return { allowed: false, cause: error, reason: "ERROR" };
  }
};

export const evaluatePermission = (
  actor: AppActor | null | undefined,
  permission: AppPermission,
  target?: unknown
): AuthzDecision => {
  if (!Object.hasOwn(POLICIES, permission)) {
    return { allowed: false, reason: "FORBIDDEN" };
  }

  const policy = POLICIES[permission] as AnyPolicy;

  return evaluatePolicy(
    actor,
    policy as (actor: AppActor, target?: unknown) => boolean,
    target
  );
};

export function can<P extends AppUntargetedPermission>(
  actor: AppActor | null | undefined,
  permission: P
): boolean;
export function can<P extends AppTargetedPermission>(
  actor: AppActor | null | undefined,
  permission: P,
  target: PermissionTarget<P>
): boolean;
export function can(
  actor: AppActor | null | undefined,
  permission: AppPermission,
  target?: unknown
): boolean {
  return evaluatePermission(actor, permission, target).allowed;
}
