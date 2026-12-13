import type { Json } from "reylo";

export const NOTIFICATION_CHANNEL = ["email", "push"] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNEL)[number];

export const NOTIFICATION_STATUS = [
  "pending",
  "sent",
  "delivered",
  "failed",
  "cancelled",
] as const;

export type NotificationStatus = (typeof NOTIFICATION_STATUS)[number];

export const NOTIFICATION_PRIORITY = [
  "low",
  "medium",
  "high",
  "critical",
] as const;

export type NotificationPriority = (typeof NOTIFICATION_PRIORITY)[number];

export const PUSH_PLATFORM = ["ios", "android", "web"] as const;

export type PushPlatform = (typeof PUSH_PLATFORM)[number];

export type NotificationProps = Record<string, Json>;

export const NOTIFICATION_TYPES = {
  SECURITY_LOGIN_NEW_DEVICE: "security.login_new_device",
  SECURITY_PASSWORD_CHANGED: "security.password_changed",
  USER_WELCOME: "user.welcome",
} as const;

export type NotificationType =
  (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

interface NotificationTypeConfig {
  channels: NotificationChannel[];
  priority: NotificationPriority;
}

export const NOTIFICATION_TYPE_CONFIG: Record<
  NotificationType,
  NotificationTypeConfig
> = {
  [NOTIFICATION_TYPES.USER_WELCOME]: {
    channels: ["email"],
    priority: "medium",
  },
  [NOTIFICATION_TYPES.SECURITY_LOGIN_NEW_DEVICE]: {
    channels: ["push", "email"],
    priority: "high",
  },
  [NOTIFICATION_TYPES.SECURITY_PASSWORD_CHANGED]: {
    channels: ["email"],
    priority: "high",
  },
} as const;

const NOTIFICATIONS_SORT_COLUMNS = {
  createdAt: "createdAt",
  status: "status",
  type: "type",
} as const;

export const NOTIFICATIONS_SORT_COLUMN_VALUES = Object.values(
  NOTIFICATIONS_SORT_COLUMNS
);
