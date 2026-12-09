import { toNullableUtcIso, toUtcIso } from "@repo/db/client";
import { getNotificationById } from "@repo/db/queries/notifications";
import type { NotificationChannel } from "@repo/shared/notifications";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Logger } from "winston";

import { db } from "@/db";
import type { Env } from "@/lib/context";
import { UnrecoverableError } from "@/lib/jobs";

import type {
  NotificationRecord,
  NotificationSummary,
  PreferencesRecord,
  PreferencesSummary,
  PushTokenRecord,
  PushTokenSummary,
} from "./types";

export const formatNotificationSummary = (
  notification: NotificationRecord
): NotificationSummary => {
  const isReadTrackable = notification.channel === "push";

  return {
    body: notification.body,
    channel: notification.channel,
    createdAt: toUtcIso(notification.createdAt),
    deliveredAt: toNullableUtcIso(notification.deliveredAt),
    id: notification.id,
    isRead: isReadTrackable ? notification.readAt !== null : null,
    priority: notification.priority,
    props: notification.props,
    readAt: isReadTrackable ? toNullableUtcIso(notification.readAt) : null,
    sentAt: toNullableUtcIso(notification.sentAt),
    status: notification.status,
    subject: notification.subject,
    type: notification.type,
  };
};

export const formatPushTokenSummary = (
  token: PushTokenRecord
): PushTokenSummary => ({
  createdAt: toUtcIso(token.createdAt),
  deviceId: token.deviceId,
  deviceName: token.deviceName,
  id: token.id,
  isActive: token.isActive,
  lastUsedAt: toNullableUtcIso(token.lastUsedAt),
  platform: token.platform,
  sessionId: token.sessionId,
});

export const formatPreferencesSummary = (
  preferences: PreferencesRecord[]
): PreferencesSummary => {
  const globalPrefs = preferences.find(
    (p) => p.typePattern === "*" || p.typePattern === "global"
  );

  const typeOverrides: PreferencesSummary["typeOverrides"] = {};

  for (const pref of preferences) {
    if (pref.typePattern !== "*" && pref.typePattern !== "global") {
      const channels: NotificationChannel[] = [];

      if (pref.emailEnabled) {
        channels.push("email");
      }

      if (pref.pushEnabled) {
        channels.push("push");
      }

      typeOverrides[pref.typePattern] = {
        channels: channels.length > 0 ? channels : undefined,
        enabled: channels.length > 0,
      };
    }
  }

  return {
    emailEnabled: globalPrefs?.emailEnabled ?? true,
    pushEnabled: globalPrefs?.pushEnabled ?? true,
    typeOverrides: Object.keys(typeOverrides).length > 0 ? typeOverrides : null,
  };
};

export const requireUserId = (c: Context<Env>): string => {
  const user = c.get("user");

  if (!user) {
    throw new HTTPException(401, { message: "Authentication required" });
  }

  return user.id;
};

export const requireSessionId = (c: Context<Env>): string => {
  const session = c.get("session");

  if (!session) {
    throw new HTTPException(401, { message: "Session not available" });
  }

  return session.id;
};

export const resolveEnabledChannels = (
  preferences: PreferencesRecord[],
  notificationType: string,
  requestedChannels: NotificationChannel[]
): NotificationChannel[] => {
  const exactMatch = preferences.find(
    (p) => p.typePattern === notificationType
  );

  const wildcardMatch = preferences.find((p) => p.typePattern === "*");
  const prefs = exactMatch ?? wildcardMatch;

  if (!prefs) {
    return requestedChannels;
  }

  const channelEnabled: Record<NotificationChannel, boolean> = {
    email: prefs.emailEnabled,
    push: prefs.pushEnabled,
  };

  return requestedChannels.filter((channel) => channelEnabled[channel]);
};

export const loadPendingNotification = async (
  notificationId: string,
  expectedChannel: NotificationChannel,
  taskLogger: Logger
): Promise<NotificationRecord | null> => {
  const notification = await getNotificationById.run(db, {
    id: notificationId,
  });

  if (!notification) {
    throw new UnrecoverableError(`Notification not found: ${notificationId}`);
  }

  if (notification.channel !== expectedChannel) {
    throw new UnrecoverableError(
      `Notification ${notificationId} channel is "${notification.channel}", expected "${expectedChannel}"`
    );
  }

  if (notification.status !== "pending") {
    taskLogger.warn("Notification is not in pending status, skipping", {
      status: notification.status,
    });

    return null;
  }

  return notification;
};
