import { sendEmail, WelcomeEmail } from "@repo/email";

import { env } from "@/env";
import { defineEventJob, EVENTS } from "@/lib/events";

export const userOnboardingJob = defineEventJob({
  handle: async (input, ctx) => {
    const taskLogger = ctx.log.child({ userId: input.userId });

    taskLogger.info("User onboarding started", {
      email: input.email,
      name: input.name,
    });

    try {
      const loginUrl = `${env.BETTER_AUTH_URL}/login`;

      const result = await sendEmail({
        props: {
          loginUrl,
          userName: input.name,
        },
        subject: "Welcome to the platform!",
        template: WelcomeEmail,
        to: input.email,
      });

      taskLogger.info("Welcome email sent successfully", {
        email: input.email,
        messageId: result.messageId,
      });

      return { sent: true };
    } catch (error) {
      taskLogger.error("Failed to send welcome email", {
        email: input.email,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  },
  name: "user-onboarding",
  on: EVENTS.USER_CREATED,
});
