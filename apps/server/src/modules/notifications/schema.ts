import { z } from "@hono/zod-openapi";
import {
  createPaginatedResponseSchema,
  paginationQuerySchema,
} from "@repo/shared/pagination";

const PUSH_PLATFORM = ["ios", "android", "web"] as const;

export type PushPlatform = (typeof PUSH_PLATFORM)[number];

const pushPlatformSchema = z
  .enum(PUSH_PLATFORM)
  .openapi("PushPlatform", { description: "Device platform", example: "ios" });

export const notificationParamsSchema = z.object({
  notificationId: z
    .string()
    .min(1)
    .openapi({
      description: "Notification ID",
      example: "ntf_abc123",
      param: { in: "path", name: "notificationId" },
    }),
});

export const pushTokenParamsSchema = z.object({
  tokenId: z
    .string()
    .min(1)
    .openapi({
      description: "Push token ID",
      example: "ptk_xyz789",
      param: { in: "path", name: "tokenId" },
    }),
});

export const listNotificationsQuerySchema = z
  .object({
    type: z.string().optional().openapi({
      description: "Filter by notification type",
      example: "security.new_device_login",
    }),
    unreadOnly: z
      .string()
      .transform((val) => val === "true")
      .optional()
      .openapi({
        description: "Only return unread notifications",
      }),
  })
  .extend(paginationQuerySchema.omit({ sort: true }).shape);

const notificationSummarySchema = z
  .object({
    body: z.string().openapi({ description: "Notification body text" }),
    createdAt: z.iso.datetime().openapi({ description: "Created timestamp" }),
    data: z
      .record(z.string(), z.unknown())
      .nullable()
      .openapi({ description: "Optional structured metadata" }),
    id: z.string().openapi({ description: "Notification ID" }),
    isRead: z
      .boolean()
      .openapi({ description: "Whether the notification is read" }),
    readAt: z.iso
      .datetime()
      .nullable()
      .openapi({ description: "When the notification was read" }),
    title: z.string().openapi({ description: "Notification title" }),
    type: z.string().openapi({
      description: "Notification type",
      example: "security.new_device_login",
    }),
  })
  .openapi("NotificationSummary");

export const listNotificationsResponseSchema = createPaginatedResponseSchema(
  notificationSummarySchema,
  "User notifications"
);

export const getNotificationResponseSchema = z.object({
  notification: notificationSummarySchema,
});

export const unreadCountResponseSchema = z.object({
  count: z.number().int().min(0).openapi({
    description: "Number of unread notifications",
    example: 3,
  }),
});

export const markReadResponseSchema = z.object({
  markedCount: z.number().int().openapi({
    description: "Number of notifications marked as read",
  }),
  success: z.boolean().openapi({ description: "Operation success status" }),
});

const pushTokenSummarySchema = z
  .object({
    createdAt: z.iso.datetime().openapi({ description: "Created timestamp" }),
    deviceId: z
      .string()
      .nullable()
      .openapi({ description: "Device identifier" }),
    deviceName: z.string().nullable().openapi({ description: "Device name" }),
    id: z.string().openapi({ description: "Push token ID" }),
    isActive: z.boolean().openapi({ description: "Whether token is active" }),
    lastUsedAt: z.iso
      .datetime()
      .nullable()
      .openapi({ description: "Last time token was used" }),
    platform: pushPlatformSchema,
    sessionId: z
      .string()
      .nullable()
      .openapi({ description: "Associated session ID" }),
  })
  .openapi("PushTokenSummary");

export const listPushTokensResponseSchema = z.object({
  tokens: z.array(pushTokenSummarySchema),
});

export const registerPushTokenBodySchema = z.object({
  deviceId: z.string().optional().openapi({
    description: "Unique device identifier",
  }),
  deviceName: z.string().max(100).optional().openapi({
    description: "Human-readable device name",
    example: "iPhone 15 Pro",
  }),
  platform: pushPlatformSchema,
  token: z.string().min(1).openapi({
    description: "Firebase Cloud Messaging (FCM) device token",
  }),
});

export const registerPushTokenResponseSchema = z.object({
  token: pushTokenSummarySchema,
});
