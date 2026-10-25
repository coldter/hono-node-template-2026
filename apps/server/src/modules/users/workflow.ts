import { sendEmail, WelcomeEmail } from "@repo/email";

import { env } from "@/env";
import { EVENTS } from "@/lib/events";
import type { EventPayloads } from "@/lib/events";
import { isHatchetEnabled, requireHatchet } from "@/lib/hatchet";
import { logger } from "@/lib/logger";
import { registerWorkflow } from "@/worker";

type UserCreatedInput = EventPayloads[typeof EVENTS.USER_CREATED];

interface UserOnboardingOutput {
  [taskName: string]: { logged: boolean } | { sent: boolean };
  logUserCreation: { logged: boolean };
  sendWelcomeEmail: { sent: boolean };
}

const createUserOnboardingWorkflow = () => {
  const hatchet = requireHatchet();

  const workflow = hatchet.workflow<UserCreatedInput, UserOnboardingOutput>({
    name: "user-onboarding",
    onEvents: [EVENTS.USER_CREATED],
  });

  workflow.task({
    fn: (input) => {
      const taskLogger = logger.child({
        userId: input.userId,
        workflow: "user-onboarding",
      });

      taskLogger.info("User onboarding started", {
        email: input.email,
        name: input.name,
      });

      taskLogger.info("User onboarding completed");

      return { logged: true };
    },
    name: "log-user-creation",
  });

  workflow.task({
    fn: async (input) => {
      const taskLogger = logger.child({
        userId: input.userId,
        workflow: "user-onboarding",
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
    name: "send-welcome-email",
  });

  return workflow;
};

if (isHatchetEnabled()) {
  registerWorkflow(createUserOnboardingWorkflow());
}
