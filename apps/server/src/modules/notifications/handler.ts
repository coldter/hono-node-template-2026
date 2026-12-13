import { OpenAPIHono } from "@hono/zod-openapi";
import { toUtcIso } from "@repo/db/client";
import type {
  NotificationRow,
  PushTokenRow,
} from "@repo/db/queries/notifications";
import { createPaginatedResponse } from "@repo/shared/pagination";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";

import type { Env } from "@/lib/context";
import { defaultHook } from "@/utils/default-hook";

import { notificationPushTokenService } from "./push-token-service";
import notificationsRoutes from "./routes";
import { notificationService } from "./service";

const app = new OpenAPIHono<Env>({ defaultHook });

const requireUserId = (c: Context<Env>): string => {
  const user = c.get("user");

  if (!user) {
    throw new HTTPException(401, { message: "Unauthorized" });
  }

  return user.id;
};

const toJsonObject = (
  value: NotificationRow["data"]
): Record<string, unknown> | null => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return null;
};

const presentNotification = (row: NotificationRow) => ({
  body: row.body,
  createdAt: toUtcIso(row.createdAt),
  data: toJsonObject(row.data),
  id: row.id,
  isRead: row.readAt !== null,
  readAt: row.readAt ? toUtcIso(row.readAt) : null,
  title: row.title,
  type: row.type,
});

const presentPushToken = (row: PushTokenRow) => ({
  createdAt: toUtcIso(row.createdAt),
  deviceId: row.deviceId,
  deviceName: row.deviceName,
  id: row.id,
  isActive: Boolean(row.isActive),
  lastUsedAt: row.lastUsedAt ? toUtcIso(row.lastUsedAt) : null,
  platform: row.platform,
  sessionId: row.sessionId,
});

const notificationsHandler = app
  .openapi(notificationsRoutes.listNotifications, async (c) => {
    const userId = requireUserId(c);
    const query = c.req.valid("query");
    const result = await notificationService.list(userId, query);

    const paginated = createPaginatedResponse({
      data: result.data,
      formatter: presentNotification,
      query,
      total: result.total,
    });

    return c.json(paginated, 200);
  })

  .openapi(notificationsRoutes.getUnreadCount, async (c) => {
    const userId = requireUserId(c);
    const count = await notificationService.getUnreadCount(userId);

    return c.json({ count }, 200);
  })

  .openapi(notificationsRoutes.markAllAsRead, async (c) => {
    const userId = requireUserId(c);
    const markedCount = await notificationService.markAllAsRead(userId);

    return c.json({ markedCount, success: true }, 200);
  })

  // Register static /push-tokens routes before /{notificationId} so the param route does not shadow them.
  .openapi(notificationsRoutes.listPushTokens, async (c) => {
    const userId = requireUserId(c);
    const tokens = await notificationPushTokenService.listPushTokens(userId);

    return c.json({ tokens: tokens.map(presentPushToken) }, 200);
  })

  .openapi(notificationsRoutes.registerPushToken, async (c) => {
    const userId = requireUserId(c);
    const session = c.get("session");
    const body = c.req.valid("json");

    if (!session) {
      throw new HTTPException(401, { message: "Session required" });
    }

    const token = await notificationPushTokenService.registerPushToken(
      userId,
      session.id,
      body
    );

    return c.json({ token: presentPushToken(token) }, 201);
  })

  .openapi(notificationsRoutes.deletePushToken, async (c) => {
    const userId = requireUserId(c);
    const { tokenId } = c.req.valid("param");

    const deactivated = await notificationPushTokenService.deactivatePushToken(
      tokenId,
      userId
    );

    if (!deactivated) {
      throw new HTTPException(404, { message: "Push token not found" });
    }

    return c.json({ success: true }, 200);
  })

  .openapi(notificationsRoutes.getNotification, async (c) => {
    const userId = requireUserId(c);
    const { notificationId } = c.req.valid("param");
    const notification = await notificationService.getById(
      userId,
      notificationId
    );

    if (!notification) {
      throw new HTTPException(404, { message: "Notification not found" });
    }

    return c.json({ notification: presentNotification(notification) }, 200);
  })

  .openapi(notificationsRoutes.markAsRead, async (c) => {
    const userId = requireUserId(c);
    const { notificationId } = c.req.valid("param");
    const marked = await notificationService.markAsRead(userId, notificationId);

    if (!marked) {
      throw new HTTPException(404, {
        message: "Notification not found or already read",
      });
    }

    return c.json({ success: true }, 200);
  });

export default notificationsHandler;
