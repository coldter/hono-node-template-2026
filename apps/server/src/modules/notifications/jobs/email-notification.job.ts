import {
  getNotificationById,
  markNotificationFailed,
  markNotificationSent,
} from "@repo/db/queries/notifications";
import type { NotificationRow } from "@repo/db/queries/notifications";
import { NotificationEmail, sendEmail } from "@repo/email";
import { z } from "zod";

import { db } from "@/db";
import { defineEventJob, EVENTS } from "@/lib/events";
import { UnrecoverableError } from "@/lib/jobs";
import { userService } from "@/modules/users/service";

const emailNotificationPropsSchema = z
  .object({
    actionLabel: z.string().optional(),
    actionUrl: z.string().optional(),
  })
  .passthrough();

const resolveAndSendEmail = (
  notification: NotificationRow,
  to: string
): Promise<{ messageId?: string }> => {
  const parsedProps = emailNotificationPropsSchema.safeParse(
    notification.props ?? {}
  );

  const props = parsedProps.success ? parsedProps.data : {};

  return sendEmail({
    props: {
      actionLabel: props.actionLabel,
      actionUrl: props.actionUrl,
      body: notification.body ?? "",
      subject: notification.subject ?? "Notification",
    },
    subject: notification.subject ?? "Notification",
    template: NotificationEmail,
    to,
  });
};

export const emailNotificationJob = defineEventJob({
  handle: async (input, ctx) => {
    const taskLogger = ctx.log.child({
      notificationId: input.notificationId,
    });

    const notification = await getNotificationById.run(db, {
      id: input.notificationId,
    });

    if (!notification) {
      throw new UnrecoverableError(
        `Notification not found: ${input.notificationId}`
      );
    }

    if (notification.channel !== "email") {
      throw new UnrecoverableError(
        `Notification ${input.notificationId} channel is "${notification.channel}", expected "email"`
      );
    }

    if (notification.status !== "pending") {
      taskLogger.warn("Notification is not in pending status, skipping", {
        status: notification.status,
      });

      return { sent: false };
    }

    const user = await userService.findById(notification.userId);

    if (!user) {
      await markNotificationFailed.run(db, {
        error_message: `User not found: ${notification.userId}`,
        id: input.notificationId,
      });

      throw new UnrecoverableError(`User not found: ${notification.userId}`);
    }

    let messageId: string | undefined;

    try {
      ({ messageId } = await resolveAndSendEmail(notification, user.email));
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);

      if (ctx.attempt >= ctx.maxAttempts) {
        await markNotificationFailed.run(db, {
          error_message: errorMsg,
          id: input.notificationId,
        });
      }

      taskLogger.error("Email send failed", {
        error: errorMsg,
        userId: notification.userId,
      });

      throw error;
    }

    await markNotificationSent.run(db, {
      id: input.notificationId,
      provider_message_id: messageId ?? null,
    });

    taskLogger.info("Email sent successfully", {
      messageId,
      userId: notification.userId,
    });

    return { messageId, sent: true };
  },
  name: "email-notification",
  on: EVENTS.NOTIFICATION_EMAIL_SEND,
});
