import {
  listActivePushTokens,
  markNotificationFailed,
  markNotificationSent,
} from "@repo/db/queries/notifications";

import { db } from "@/db";
import { defineEventJob, EVENTS } from "@/lib/events";
import { getPushProvider } from "@/lib/firebase";
import { loadPendingNotification } from "@/modules/notifications/helpers";
import { notificationPushTokenService } from "@/modules/notifications/push-token-service";

export const pushNotificationJob = defineEventJob({
  handle: async (input, ctx) => {
    const taskLogger = ctx.log.child({
      notificationId: input.notificationId,
    });

    const notification = await loadPendingNotification(
      input.notificationId,
      "push",
      taskLogger
    );

    if (!notification) {
      return { deliveredCount: 0, failedCount: 0, sent: false };
    }

    const tokens = await listActivePushTokens.run(db, {
      user_id: notification.userId,
    });

    if (tokens.length === 0) {
      taskLogger.warn("No active push tokens for user", {
        userId: notification.userId,
      });

      await markNotificationFailed.run(db, {
        error_message: "No active push tokens",
        id: input.notificationId,
      });

      return { deliveredCount: 0, failedCount: 0, sent: false };
    }

    const provider = getPushProvider();
    let deliveredCount = 0;
    let failedCount = 0;
    let transientFailureCount = 0;

    const sendResults = await Promise.all(
      tokens.map(async (pushToken) => {
        try {
          const result = await provider.send({
            data: {
              body: notification.body ?? "",
              deepLink: `notification/${notification.id}`,
              notificationId: notification.id,
              priority: notification.priority,
              title: notification.subject ?? "",
              type: notification.type,
            },
            token: pushToken.token,
          });

          return { error: undefined, pushToken, result } as const;
        } catch (error) {
          return { error, pushToken, result: undefined } as const;
        }
      })
    );

    const invalidTokens: { id: string; token: string }[] = [];

    for (const settled of sendResults) {
      const { pushToken, result, error } = settled;

      if (error !== undefined || result === undefined) {
        failedCount += 1;
        transientFailureCount += 1;
        taskLogger.warn("Push failed for device", {
          error,
          tokenId: pushToken.id,
        });
        continue;
      }

      if (result.success) {
        deliveredCount += 1;
        taskLogger.info("Push sent to device", {
          messageId: result.messageId,
          tokenId: pushToken.id,
        });
      } else {
        failedCount += 1;
        taskLogger.warn("Push failed for device", {
          error: result.error,
          invalidToken: result.invalidToken,
          tokenId: pushToken.id,
        });

        if (result.invalidToken) {
          invalidTokens.push({ id: pushToken.id, token: pushToken.token });
        } else {
          transientFailureCount += 1;
        }
      }
    }

    if (invalidTokens.length > 0) {
      await Promise.all(
        invalidTokens.map(({ token }) =>
          notificationPushTokenService.deletePushTokenByToken(token)
        )
      );

      for (const { id } of invalidTokens) {
        taskLogger.info("Removed invalid push token", { tokenId: id });
      }
    }

    if (deliveredCount === 0) {
      const errorMessage = `All ${failedCount} push tokens failed`;

      if (transientFailureCount > 0 && ctx.attempt < ctx.maxAttempts) {
        throw new Error(errorMessage);
      }

      await markNotificationFailed.run(db, {
        error_message: errorMessage,
        id: input.notificationId,
      });
    } else {
      await markNotificationSent.run(db, {
        id: input.notificationId,
        provider_message_id: null,
      });
    }

    taskLogger.info("Push notification job complete", {
      deliveredCount,
      failedCount,
      userId: notification.userId,
    });

    return { deliveredCount, failedCount, sent: deliveredCount > 0 };
  },
  name: "push-notification",
  on: EVENTS.NOTIFICATION_PUSH_SEND,
});
