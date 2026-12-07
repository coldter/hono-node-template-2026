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
  PushPlatform,
} from "@repo/shared/notifications";

import type { PaginationQuery } from "@/utils/pagination";

import type { NotificationsSortColumn, NotificationType } from "./constants";

export {
  type NotificationChannel,
  type NotificationPriority,
  type NotificationProps,
  type NotificationStatus,
  type PushPlatform,
} from "@repo/shared/notifications";

export interface ListNotificationsQuery extends PaginationQuery {
  channel?: NotificationChannel;
  sort?: NotificationsSortColumn;
  status?: NotificationStatus;
  type?: string;
  unreadOnly?: boolean;
}

export interface SendNotificationInput {
  body: string;

  channels?: NotificationChannel[];

  priority?: NotificationPriority;

  props?: NotificationProps;
  subject: string;
  type: NotificationType;
  userId: string;
}

export interface RegisterPushTokenInput {
  deviceId?: string;
  deviceName?: string;
  platform: PushPlatform;

  token: string;
}

export interface UpdatePreferencesInput {
  emailEnabled?: boolean;
  pushEnabled?: boolean;

  typeOverrides?: Record<
    string,
    {
      channels?: NotificationChannel[];
      enabled?: boolean;
    }
  >;
}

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
