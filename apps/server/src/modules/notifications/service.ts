import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import {
  countNotificationsByUser,
  countUnreadNotifications,
  createNotification,
  getNotificationByIdAndUser,
  listNotificationsByUser,
  markAllNotificationsRead,
  markNotificationRead,
} from "@repo/db/queries/notifications";
import type { NotificationRow } from "@repo/db/queries/notifications";
import { NotificationEmail, sendEmail } from "@repo/email";
import type { Json } from "reylo";

import { db, getAffectedRows, withTransaction } from "@/db";
import type { Executor } from "@/db";
import { getPushProvider } from "@/lib/firebase";
import type { PushProvider } from "@/lib/firebase";
import { logger } from "@/lib/logger";

import { notificationPushTokenService } from "./push-token-service";

type NotificationData = Record<string, Json>;

export interface SendNotificationInput {
  body: string;
  data?: NotificationData;
  email?: {
    actionLabel?: string;
    actionUrl?: string;
    to: string;
  };
  push?: boolean;
  title: string;
  type: string;
  userId: string;
}

export interface ListNotificationsQuery {
  order?: "asc" | "desc";
  page: number;
  perPage: number;
  type?: string;
  unreadOnly?: boolean;
}

export interface SendNotificationResult {
  emailSent: boolean;
  notificationId: string;
  pushFailed: number;
  pushPruned: number;
  pushSent: number;
}

const toPushData = (
  notificationId: string,
  type: string,
  data?: NotificationData
): Record<string, string> => {
  const payload: Record<string, string> = { notificationId, type };

  if (!data) {
    return payload;
  }

  for (const [key, value] of Object.entries(data)) {
    if (value !== null && value !== undefined) {
      payload[key] = typeof value === "string" ? value : JSON.stringify(value);
    }
  }

  return payload;
};

interface NotificationServiceDeps {
  createRow: (
    executor: Executor,
    params: {
      body: string;
      data: NotificationData | null;
      id: string;
      title: string;
      type: string;
      user_id: string;
    }
  ) => Promise<unknown>;
  deleteInvalidToken: (token: string, executor: Executor) => Promise<boolean>;
  getPushProvider: () => PushProvider;
  listPushTokens: (
    userId: string,
    executor: Executor
  ) => Promise<{ token: string }[]>;
  sendNotificationEmail: (params: {
    actionLabel?: string;
    actionUrl?: string;
    body: string;
    subject: string;
    to: string;
  }) => Promise<unknown>;
}

const defaultDeps: NotificationServiceDeps = {
  createRow: (executor, params) => createNotification.run(executor, params),
  deleteInvalidToken: (token, executor) =>
    notificationPushTokenService.deletePushTokenByToken(token, executor),
  getPushProvider,
  listPushTokens: (userId, executor) =>
    notificationPushTokenService.listPushTokens(userId, executor),
  sendNotificationEmail: ({ actionLabel, actionUrl, body, subject, to }) =>
    sendEmail({
      props: { actionLabel, actionUrl, body, subject },
      subject,
      template: NotificationEmail,
      to,
    }),
};

const createNotificationService = (
  deps: NotificationServiceDeps = defaultDeps
) => ({
  getById(
    userId: string,
    notificationId: string,
    executor: Executor = db
  ): Promise<NotificationRow | null> {
    return getNotificationByIdAndUser.run(executor, {
      id: notificationId,
      user_id: userId,
    });
  },

  async getUnreadCount(
    userId: string,
    executor: Executor = db
  ): Promise<number> {
    const result = await countUnreadNotifications.run(executor, {
      user_id: userId,
    });

    return Number(result.total ?? 0);
  },

  async list(
    userId: string,
    query: ListNotificationsQuery,
    executor: Executor = db
  ): Promise<{ data: NotificationRow[]; total: number }> {
    const offset = (query.page - 1) * query.perPage;
    const listFilters = {
      order: query.order ?? "desc",
      ...(query.type === undefined ? {} : { type: query.type }),
      ...(query.unreadOnly === undefined
        ? {}
        : { unreadOnly: query.unreadOnly }),
    };
    const countFilters = {
      ...(query.type === undefined ? {} : { type: query.type }),
      ...(query.unreadOnly === undefined
        ? {}
        : { unreadOnly: query.unreadOnly }),
    };

    const [rows, countResult] = await Promise.all([
      listNotificationsByUser.run(executor, {
        filters: listFilters,
        limit: query.perPage,
        offset,
        user_id: userId,
      }),
      countNotificationsByUser.run(executor, {
        filters: countFilters,
        user_id: userId,
      }),
    ]);

    return {
      data: rows,
      total: Number(countResult.total ?? 0),
    };
  },

  markAllAsRead(userId: string, executor: Executor = db): Promise<number> {
    return withTransaction(executor, async (tx) => {
      await markAllNotificationsRead.run(tx, { user_id: userId });

      return getAffectedRows(tx);
    });
  },

  markAsRead(
    userId: string,
    notificationId: string,
    executor: Executor = db
  ): Promise<boolean> {
    return withTransaction(executor, async (tx) => {
      await markNotificationRead.run(tx, {
        id: notificationId,
        user_id: userId,
      });

      return (await getAffectedRows(tx)) > 0;
    });
  },

  async send(
    input: SendNotificationInput,
    executor: Executor = db
  ): Promise<SendNotificationResult> {
    const notificationId = generatePrefixedCuid(ID_PREFIXES.notification);

    await deps.createRow(executor, {
      body: input.body,
      data: input.data ?? null,
      id: notificationId,
      title: input.title,
      type: input.type,
      user_id: input.userId,
    });

    let pushSent = 0;
    let pushFailed = 0;
    let pushPruned = 0;

    if (input.push !== false) {
      const tokens = await deps.listPushTokens(input.userId, executor);

      if (tokens.length > 0) {
        const provider = deps.getPushProvider();
        const pushData = toPushData(notificationId, input.type, input.data);

        const outcomes = await Promise.all(
          tokens.map(async ({ token }) => {
            const result = await provider.send({
              body: input.body,
              data: pushData,
              title: input.title,
              token,
            });

            if (!result.success && result.invalidToken) {
              await deps.deleteInvalidToken(token, executor);
            }

            return result;
          })
        );

        for (const outcome of outcomes) {
          if (outcome.success) {
            pushSent += 1;
          } else {
            pushFailed += 1;

            if (outcome.invalidToken) {
              pushPruned += 1;
            }
          }
        }

        if (pushFailed > 0) {
          logger.warn("Some push notification deliveries failed", {
            notificationId,
            pushFailed,
            pushPruned,
            pushSent,
            userId: input.userId,
          });
        }
      }
    }

    let emailSent = false;

    if (input.email) {
      try {
        await deps.sendNotificationEmail({
          actionLabel: input.email.actionLabel,
          actionUrl: input.email.actionUrl,
          body: input.body,
          subject: input.title,
          to: input.email.to,
        });
        emailSent = true;
      } catch (error) {
        logger.warn("Failed to send notification email", {
          error: error instanceof Error ? error.message : String(error),
          notificationId,
          userId: input.userId,
        });
      }
    }

    return {
      emailSent,
      notificationId,
      pushFailed,
      pushPruned,
      pushSent,
    };
  },
});

export const notificationService = createNotificationService();
