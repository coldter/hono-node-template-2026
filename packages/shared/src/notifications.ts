export const NOTIFICATION_STATUS = [
  "pending",
  "sent",
  "delivered",
  "failed",
  "cancelled",
] as const;

export type NotificationStatus = (typeof NOTIFICATION_STATUS)[number];

export const NOTIFICATION_CHANNEL = ["email", "push"] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNEL)[number];

export const NOTIFICATION_PRIORITY = [
  "low",
  "medium",
  "high",
  "critical",
] as const;

export type NotificationPriority = (typeof NOTIFICATION_PRIORITY)[number];

export const PUSH_PLATFORM = ["ios", "android", "web"] as const;

export type PushPlatform = (typeof PUSH_PLATFORM)[number];

export type NotificationPropsScalar = string | number | boolean | null;

export type NotificationPropsRecord = Record<string, NotificationPropsScalar>;

export type NotificationProps = Record<
  string,
  NotificationPropsScalar | NotificationPropsScalar[] | NotificationPropsRecord
>;
