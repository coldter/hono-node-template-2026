export const ACTOR_TYPES = {
  API: "api",
  SYSTEM: "system",
  USER: "user",
} as const;

export type ActorType = (typeof ACTOR_TYPES)[keyof typeof ACTOR_TYPES];

export const ACTOR_TYPE_VALUES: readonly ActorType[] =
  Object.values(ACTOR_TYPES);

export const TARGET_TYPES = {
  ROLE: "role",
  SESSION: "session",
  USER: "user",
} as const;

export type TargetType = (typeof TARGET_TYPES)[keyof typeof TARGET_TYPES];

export const TARGET_TYPE_VALUES: readonly TargetType[] =
  Object.values(TARGET_TYPES);

export const AUDIT_EVENTS = {
  AUTH: {
    LOGIN_FAILED: { event: "auth.login.failed" },
    LOGIN_SUCCESS: { event: "auth.login.success" },
    LOGOUT: { event: "auth.logout" },
    PASSWORD_CHANGED: { event: "auth.password.changed" },
    SESSION_REVOKED: { event: "auth.session.revoked" },
  },
  ROLE: {
    ASSIGNED: { event: "role.assigned" },
    CREATED: { event: "role.created" },
    DELETED: { event: "role.deleted" },
    UNASSIGNED: { event: "role.unassigned" },
    UPDATED: { event: "role.updated" },
  },
  USER: {
    ACTIVATED: { event: "user.activated" },
    CREATED: { event: "user.created" },
    DEACTIVATED: { event: "user.deactivated" },
    DELETED: { event: "user.deleted" },
    LISTED: { event: "user.listed" },
    UNLOCKED: { event: "user.unlocked" },
    UPDATED: { event: "user.updated" },
    VIEWED: { event: "user.viewed" },
  },
} as const;

type AuditEventObject = {
  [K in keyof typeof AUDIT_EVENTS]: {
    [E in keyof (typeof AUDIT_EVENTS)[K]]: (typeof AUDIT_EVENTS)[K][E];
  }[keyof (typeof AUDIT_EVENTS)[K]];
}[keyof typeof AUDIT_EVENTS];

export type AuditEventKey = AuditEventObject extends { event: infer E }
  ? E extends string
    ? E
    : string
  : string;

export const AUDIT_EVENT_KEYS: readonly AuditEventKey[] = Object.values(
  AUDIT_EVENTS
)
  .flatMap((group) => Object.values(group))
  .map((entry) => entry.event);

type AuditLogMetadataScalar = string | number | boolean | null;

type AuditLogMetadataValue = AuditLogMetadataScalar | AuditLogMetadataScalar[];

export interface FieldChange<T = unknown> {
  from: T;
  to: T;
}

export type AuditLogMetadata = {
  changedFields?: string[];
  changes?: Record<string, FieldChange>;
} & Record<string, AuditLogMetadataValue | Record<string, FieldChange>>;
