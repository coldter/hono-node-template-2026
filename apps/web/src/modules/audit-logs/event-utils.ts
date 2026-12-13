import type { AuditEventKey } from "@repo/shared/audit";

import type { ListAuditLogsResponse } from "@/api.gen/types.gen";

export type AuditLogMetadata = Record<string, unknown>;

type RawAuditLogMetadata = ListAuditLogsResponse["data"][number]["metadata"];

const TONE_CLASSES = {
  amber: {
    badge:
      "bg-amber-600/10 text-amber-700 border-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
    dot: "bg-amber-500",
  },
  blue: {
    badge:
      "bg-blue-600/15 text-blue-700 border-blue-600/20 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  emerald: {
    badge:
      "bg-emerald-600/15 text-emerald-700 border-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  fuchsia: {
    badge:
      "bg-fuchsia-600/10 text-fuchsia-700 border-fuchsia-600/20 dark:bg-fuchsia-500/10 dark:text-fuchsia-400 dark:border-fuchsia-500/20",
    dot: "bg-fuchsia-500",
  },
  indigo: {
    badge:
      "bg-indigo-600/10 text-indigo-700 border-indigo-600/20 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20",
    dot: "bg-indigo-500",
  },
  orange: {
    badge:
      "bg-orange-600/10 text-orange-700 border-orange-600/20 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20",
    dot: "bg-orange-500",
  },
  purple: {
    badge:
      "bg-purple-600/10 text-purple-700 border-purple-600/20 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/20",
    dot: "bg-violet-500",
  },
  red: {
    badge:
      "bg-red-600/15 text-red-700 border-red-600/20 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/20",
    dot: "bg-red-500",
  },
  sky: {
    badge:
      "bg-sky-600/10 text-sky-700 border-sky-600/20 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20",
    dot: "bg-sky-500",
  },
  slate: {
    badge:
      "bg-slate-600/10 text-slate-600 border-slate-600/15 dark:bg-slate-400/10 dark:text-slate-400 dark:border-slate-400/15",
    dot: "bg-slate-500",
  },
  teal: {
    badge:
      "bg-teal-600/10 text-teal-700 border-teal-600/20 dark:bg-teal-500/10 dark:text-teal-400 dark:border-teal-500/20",
    dot: "bg-teal-500",
  },
  violet: {
    badge:
      "bg-violet-600/15 text-violet-700 border-violet-600/20 dark:bg-violet-500/15 dark:text-violet-400 dark:border-violet-500/20",
    dot: "bg-violet-500",
  },
} as const;

type Tone = keyof typeof TONE_CLASSES;

const EVENT_META = {
  "auth.login.failed": {
    action: "failed to log in",
    icon: "ShieldX",
    label: "Login Failed",
    tone: "red",
  },
  "auth.login.success": {
    action: "successfully logged in.",
    icon: "LogIn",
    label: "Login Success",
    tone: "emerald",
  },
  "auth.logout": {
    action: "logged out.",
    icon: "LogOut",
    label: "Logout",
    tone: "slate",
  },
  "auth.password.changed": {
    action: "changed the password.",
    icon: "KeyRound",
    label: "Password Changed",
    tone: "amber",
  },
  "auth.session.revoked": {
    action: "revoked a session.",
    icon: "ShieldAlert",
    label: "Session Revoked",
    tone: "orange",
  },
  "role.assigned": {
    action: "changed role assignments.",
    icon: "ShieldCheck",
    label: "Role Assigned",
    tone: "indigo",
  },
  "role.created": {
    action: "created a new role.",
    icon: "ShieldCheck",
    label: "Role Created",
    tone: "violet",
  },
  "role.deleted": {
    action: "deleted a role.",
    icon: "ShieldX",
    label: "Role Deleted",
    tone: "red",
  },
  "role.unassigned": {
    action: "removed role assignments.",
    icon: "ShieldAlert",
    label: "Role Unassigned",
    tone: "fuchsia",
  },
  "role.updated": {
    action: "updated a role.",
    icon: "Shield",
    label: "Role Updated",
    tone: "purple",
  },
  "user.activated": {
    action: "activated the user.",
    icon: "UserCheck",
    label: "User Activated",
    tone: "emerald",
  },
  "user.created": {
    action: "created a new user account.",
    icon: "UserPlus",
    label: "User Created",
    tone: "blue",
  },
  "user.deactivated": {
    action: "deactivated the user.",
    icon: "UserX",
    label: "User Deactivated",
    tone: "orange",
  },
  "user.deleted": {
    action: "deleted a user account.",
    icon: "UserMinus",
    label: "User Deleted",
    tone: "red",
  },
  "user.listed": {
    action: "listed users.",
    icon: "List",
    label: "Users Listed",
    tone: "slate",
  },
  "user.unlocked": {
    action: "unlocked the user account.",
    icon: "Unlock",
    label: "User Unlocked",
    tone: "teal",
  },
  "user.updated": {
    action: "updated user details.",
    icon: "UserCog",
    label: "User Updated",
    tone: "sky",
  },
  "user.viewed": {
    action: "viewed user details.",
    icon: "Eye",
    label: "User Viewed",
    tone: "slate",
  },
} as const satisfies Record<
  AuditEventKey,
  { action: string; icon: string; label: string; tone: Tone }
>;

export type KnownEventIconName =
  | (typeof EVENT_META)[AuditEventKey]["icon"]
  | "Activity";

const isKnownEvent = (event: string): event is AuditEventKey =>
  Object.hasOwn(EVENT_META, event);

export const decodeAuditLogMetadata = (
  metadata: RawAuditLogMetadata
): AuditLogMetadata | null =>
  metadata && typeof metadata === "object" && !Array.isArray(metadata)
    ? metadata
    : null;

export const formatMetadataValue = (value: unknown): string => {
  if (value === null || value === undefined) {
    return "null";
  }

  if (Array.isArray(value)) {
    return value.map(formatMetadataValue).join(", ");
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
};

export const getEventDisplayName = (event: string): string =>
  isKnownEvent(event) ? EVENT_META[event].label : event;

export const getEventBadgeStyle = (event: string): { className: string } => ({
  className: isKnownEvent(event)
    ? TONE_CLASSES[EVENT_META[event].tone].badge
    : "",
});

export const getEventBadgeDotClassName = (event: string): string =>
  isKnownEvent(event)
    ? TONE_CLASSES[EVENT_META[event].tone].dot
    : "bg-slate-500";

export const getEventIconName = (event: string): KnownEventIconName =>
  isKnownEvent(event) ? EVENT_META[event].icon : "Activity";

const ACTOR_LABELS: Record<string, string> = {
  api: "API",
  system: "System",
  user: "User",
};

const TARGET_LABELS: Record<string, string> = {
  role: "Role",
  session: "Session",
  user: "User",
};

export const getActorTypeLabel = (actorType: string): string =>
  ACTOR_LABELS[actorType] ?? actorType;

export const getTargetTypeLabel = (targetType: string | null): string =>
  targetType ? (TARGET_LABELS[targetType] ?? targetType) : "N/A";

const getActorPhrase = (actorType: string): string => {
  if (actorType === "system") {
    return "The system";
  }

  if (actorType === "api") {
    return "An API call";
  }

  return "A user";
};

export const getEventDescription = (
  event: string,
  actorType: string,
  metadata: AuditLogMetadata | null
): string => {
  const actor = getActorPhrase(actorType);

  if (event === "auth.login.failed") {
    const reason =
      typeof metadata?.reason === "string" && metadata.reason
        ? ` (${metadata.reason.replaceAll("_", " ")})`
        : "";
    const attempts =
      typeof metadata?.attempts === "number" && metadata.attempts > 0
        ? ` Attempt #${metadata.attempts}.`
        : "";

    return `${actor} failed to log in${reason}.${attempts}`;
  }

  if (event === "user.deactivated") {
    const reason =
      typeof metadata?.reason === "string" && metadata.reason
        ? ` Reason: ${metadata.reason}`
        : "";

    return `${actor} deactivated the user.${reason}`;
  }

  return isKnownEvent(event)
    ? `${actor} ${EVENT_META[event].action}`
    : `${actor} performed "${event}".`;
};
