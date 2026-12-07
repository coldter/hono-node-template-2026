import {
  getNotificationById,
  markNotificationFailed,
  markNotificationSent,
} from "@repo/db/queries/notifications";
import type { NotificationRow } from "@repo/db/queries/notifications";
import { NotificationEmail, sendEmail } from "@repo/email";
import { z } from "zod";

import { db } from "@/db";
import { EVENTS } from "@/lib/events";
import type { EventPayloads } from "@/lib/events";
import { isHatchetEnabled, requireHatchet } from "@/lib/hatchet";
import { logger } from "@/lib/logger";
import { userService } from "@/modules/users/service";
import { registerWorkflow } from "@/worker";

type EmailNotificationInput =
  EventPayloads[typeof EVENTS.NOTIFICATION_EMAIL_SEND];

interface EmailNotificationOutput {
  [taskName: string]: { messageId?: string; sent: boolean };
  sendEmail: { sent: boolean; messageId?: string };
}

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

const createEmailNotificationWorkflow = () => {
  const hatchet = requireHatchet();

  const workflow = hatchet.workflow<
    EmailNotificationInput,
    EmailNotificationOutput
  >({
    name: "email-notification",
    onEvents: [EVENTS.NOTIFICATION_EMAIL_SEND],
  });

  workflow.task({
    fn: async (input) => {
      const taskLogger = logger.child({
        notificationId: input.notificationId,
        workflow: "email-notification",
      });

      const notification = await getNotificationById.run(db, {
        id: input.notificationId,
      });

      if (!notification) {
        throw new Error(`Notification not found: ${input.notificationId}`);
      }

      if (notification.channel !== "email") {
        throw new Error(
          `Notification ${input.notificationId} channel is "${notification.channel}", expected "email"`
        );
      }

      const user = await userService.findById(notification.userId);

      if (!user) {
        await markNotificationFailed.run(db, {
          error_message: `User not found: ${notification.userId}`,
          id: input.notificationId,
        });

        throw new Error(`User not found: ${notification.userId}`);
      }

      let messageId: string | undefined;

      try {
        ({ messageId } = await resolveAndSendEmail(notification, user.email));
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);

        await markNotificationFailed.run(db, {
          error_message: errorMsg,
          id: input.notificationId,
        });

        taskLogger.error("Email send failed", {
          error: errorMsg,
          userId: notification.userId,
        });

        return { sent: false };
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
    name: "send-email",
  });

  return workflow;
};

if (isHatchetEnabled()) {
  registerWorkflow(createEmailNotificationWorkflow());
}
