import { OpenAPIHono } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";

import type { Env } from "@/lib/context";
import { defaultHook } from "@/utils/default-hook";

import {
  formatNotificationSummary,
  formatPreferencesSummary,
  formatPushTokenSummary,
  requireSessionId,
  requireUserId,
} from "./helpers";
import { notificationPreferencesService } from "./preferences-service";
import { notificationPushTokenService } from "./push-token-service";
import { notificationQueryService } from "./query-service";
import notificationsRoutes from "./routes";

const app = new OpenAPIHono<Env>({ defaultHook });

const notificationsHandler = app
  .openapi(notificationsRoutes.listNotifications, async (c) => {
    const userId = requireUserId(c);
    const query = c.req.valid("query");

    const result = await notificationQueryService.listByUser(userId, query);

    return c.json(
      {
        data: result.data.map(formatNotificationSummary),
        meta: result.meta,
      },
      200
    );
  })

  // Static paths must be registered before parameterized /{notificationId}.
  .openapi(notificationsRoutes.getPreferences, async (c) => {
    const userId = requireUserId(c);

    const preferences =
      await notificationPreferencesService.ensureDefaultPreferences(userId);

    return c.json({ preferences: formatPreferencesSummary(preferences) }, 200);
  })

  .openapi(notificationsRoutes.updatePreferences, async (c) => {
    const userId = requireUserId(c);
    const body = c.req.valid("json");

    const preferences = await notificationPreferencesService.updatePreferences(
      userId,
      body
    );

    return c.json({ preferences: formatPreferencesSummary(preferences) }, 200);
  })

  .openapi(notificationsRoutes.getUnreadCount, async (c) => {
    const userId = requireUserId(c);

    const count = await notificationQueryService.getUnreadCount(userId);

    return c.json({ count }, 200);
  })

  .openapi(notificationsRoutes.markAllAsRead, async (c) => {
    const userId = requireUserId(c);

    const markedCount = await notificationQueryService.markAllAsRead(userId);

    return c.json({ markedCount, success: true }, 200);
  })

  .openapi(notificationsRoutes.listPushTokens, async (c) => {
    const userId = requireUserId(c);

    const tokens = await notificationPushTokenService.listPushTokens(userId);

    return c.json({ tokens: tokens.map(formatPushTokenSummary) }, 200);
  })

  .openapi(notificationsRoutes.registerPushToken, async (c) => {
    const userId = requireUserId(c);
    const sessionId = requireSessionId(c);
    const body = c.req.valid("json");

    const token = await notificationPushTokenService.registerPushToken(
      userId,
      sessionId,
      body
    );

    return c.json({ token: formatPushTokenSummary(token) }, 201);
  })

  .openapi(notificationsRoutes.deletePushToken, async (c) => {
    const userId = requireUserId(c);
    const { tokenId } = c.req.valid("param");

    const success = await notificationPushTokenService.deactivatePushToken(
      tokenId,
      userId
    );

    if (!success) {
      throw new HTTPException(404, { message: "Push token not found" });
    }

    return c.json({ success: true }, 200);
  })

  .openapi(notificationsRoutes.getNotification, async (c) => {
    const userId = requireUserId(c);
    const { notificationId } = c.req.valid("param");

    const notification = await notificationQueryService.findByIdAndUser(
      notificationId,
      userId
    );

    if (!notification) {
      throw new HTTPException(404, { message: "Notification not found" });
    }

    return c.json(
      { notification: formatNotificationSummary(notification) },
      200
    );
  })

  .openapi(notificationsRoutes.markAsRead, async (c) => {
    const userId = requireUserId(c);
    const { notificationId } = c.req.valid("param");

    const notification = await notificationQueryService.markAsRead(
      notificationId,
      userId
    );

    if (!notification) {
      throw new HTTPException(404, { message: "Notification not found" });
    }

    return c.json({ success: true }, 200);
  });

export default notificationsHandler;
