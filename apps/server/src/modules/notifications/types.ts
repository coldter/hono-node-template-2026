import type { z } from "@hono/zod-openapi";
import type {
  NotificationPreferenceRow,
  NotificationRow,
  PushTokenRow,
} from "@repo/db/queries/notifications";

import type {
  NotificationChannel,
  NotificationPriority,
  NotificationProps,
  NotificationStatus,
  NotificationType,
  PushPlatform,
} from "./constants";
import type {
  listNotificationsQuerySchema,
  registerPushTokenBodySchema,
  updatePreferencesBodySchema,
} from "./schema";

export type ListNotificationsQuery = z.infer<
  typeof listNotificationsQuerySchema
>;

export interface SendNotificationInput {
  body: string;
  channels?: NotificationChannel[];
  priority?: NotificationPriority;
  props?: NotificationProps;
  subject: string;
  type: NotificationType;
  userId: string;
}

export type RegisterPushTokenInput = z.infer<
  typeof registerPushTokenBodySchema
>;

export type UpdatePreferencesInput = z.infer<
  typeof updatePreferencesBodySchema
>;

export type NotificationRecord = NotificationRow;

export interface NotificationSummary {
  body: string | null;
  channel: NotificationChannel;
  createdAt: string;
  deliveredAt: string | null;
  id: string;
  isRead: boolean | null;
  priority: NotificationPriority;
  props: NotificationRow["props"];
  readAt: string | null;
  sentAt: string | null;
  status: NotificationStatus;
  subject: string | null;
  type: string;
}

export type PushTokenRecord = PushTokenRow;

export interface PushTokenSummary {
  createdAt: string;
  deviceId: string | null;
  deviceName: string | null;
  id: string;
  isActive: boolean;
  lastUsedAt: string | null;
  platform: PushPlatform;
  sessionId: string | null;
}

export type PreferencesRecord = NotificationPreferenceRow;

export interface PreferencesSummary {
  emailEnabled: boolean;
  pushEnabled: boolean;
  typeOverrides: Record<
    string,
    {
      channels?: NotificationChannel[];
      enabled?: boolean;
    }
  > | null;
}

export interface SendResult {
  channels: NotificationChannel[];
  failedChannels: { channel: NotificationChannel; error: string }[];
  notificationIds: string[];
  sentChannels: NotificationChannel[];
}
