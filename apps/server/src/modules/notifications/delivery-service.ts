import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import { createNotification } from "@repo/db/queries/notifications";

import { db } from "@/db";
import { EVENTS, isJobsEnabled, pushEvent } from "@/lib/events";
import { logger } from "@/lib/logger";

import { NOTIFICATION_TYPE_CONFIG } from "./constants";
import { resolveEnabledChannels } from "./helpers";
import { notificationPreferencesService } from "./preferences-service";
import type { SendNotificationInput, SendResult } from "./types";

export const notificationDeliveryService = {
  async send(input: SendNotificationInput): Promise<SendResult> {
    const typeConfig = NOTIFICATION_TYPE_CONFIG[input.type];

    const requestedChannels = input.channels ??
      typeConfig?.channels ?? ["push"];

    const priority = input.priority ?? typeConfig?.priority ?? "medium";

    const preferences = await notificationPreferencesService.getPreferences(
      input.userId
    );

    const channels = resolveEnabledChannels(
      preferences,
      input.type,
      requestedChannels
    );

    if (channels.length === 0) {
      return {
        channels: requestedChannels,
        failedChannels: [],
        notificationIds: [],
        sentChannels: [],
      };
    }

    const sentChannels: SendResult["sentChannels"] = [];
    const failedChannels: SendResult["failedChannels"] = [];
    const notificationIds: string[] = [];

    const perChannel = await Promise.all(
      channels.map(
        async (
          channel
        ): Promise<{
          channel: (typeof channels)[number];
          error?: string;
          notificationId?: string;
        }> => {
          try {
            const notificationId = generatePrefixedCuid(
              ID_PREFIXES.notification
            );

            await createNotification.run(db, {
              body: input.body,
              channel,
              id: notificationId,
              priority,
              props: input.props ?? null,
              subject: input.subject,
              type: input.type,
              user_id: input.userId,
            });

            if (isJobsEnabled()) {
              const eventName =
                channel === "email"
                  ? EVENTS.NOTIFICATION_EMAIL_SEND
                  : EVENTS.NOTIFICATION_PUSH_SEND;

              const pushResult = await pushEvent(eventName, {
                notificationId,
              });

              if (!pushResult.success) {
                const errorMessage =
                  pushResult.error?.message ??
                  "Failed to dispatch delivery job";
                logger.warn(
                  `Failed to dispatch ${channel} delivery event for notification ${notificationId}`,
                  { error: errorMessage }
                );

                return { channel, error: errorMessage, notificationId };
              }
            } else {
              logger.info(
                `Background jobs disabled, skipping ${channel} delivery for notification ${notificationId}`
              );
            }

            return { channel, notificationId };
          } catch (error) {
            return {
              channel,
              error: error instanceof Error ? error.message : "Unknown error",
            };
          }
        }
      )
    );

    for (const result of perChannel) {
      if (result.notificationId) {
        notificationIds.push(result.notificationId);
      }

      if (result.error) {
        failedChannels.push({ channel: result.channel, error: result.error });
      } else {
        sentChannels.push(result.channel);
      }
    }

    return {
      channels: requestedChannels,
      failedChannels,
      notificationIds,
      sentChannels,
    };
  },
};
