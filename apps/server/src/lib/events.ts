import type { PushEventOptions } from "@hatchet-dev/typescript-sdk/clients/event/event-client";

import { env } from "@/env";
import { getHatchet } from "@/lib/hatchet";
import { logger } from "@/lib/logger";
import { recordHatchetEventPush } from "@/lib/metrics";
import { redactSensitiveFields } from "@/lib/otel-config";
import { addSpanEvent } from "@/lib/otel-utils";

export const EVENTS = {
  NOTIFICATION_EMAIL_SEND: "notification.email.send",
  NOTIFICATION_PUSH_SEND: "notification.push.send",
  USER_CREATED: "user.created",
} as const;

export interface EventPayloads {
  [EVENTS.USER_CREATED]: {
    userId: string;
    email: string;
    name: string;
  };
  [EVENTS.NOTIFICATION_EMAIL_SEND]: {
    notificationId: string;
  };
  [EVENTS.NOTIFICATION_PUSH_SEND]: {
    notificationId: string;
  };
}

export interface PushEventResult {
  success: boolean;
  error?: Error;
}

export const pushEvent = async <K extends keyof EventPayloads>(
  eventName: K,
  payload: EventPayloads[K],
  options?: PushEventOptions
): Promise<PushEventResult> => {
  const hatchet = getHatchet();

  if (!hatchet) {
    logger.debug(`Hatchet disabled, skipping event: ${eventName}`);

    return { success: true };
  }

  try {
    addSpanEvent("hatchet.event.push", { eventName });
    await hatchet.events.push(eventName, payload, options);
    recordHatchetEventPush(eventName, "success");
    logger.debug(`Event pushed: ${eventName}`, { payload });

    return { success: true };
  } catch (error) {
    recordHatchetEventPush(eventName, "failure");
    const err = error instanceof Error ? error : new Error(String(error));

    if (env.NODE_ENV === "development") {
      logger.error(`[HATCHET] Failed to push event: ${eventName}`, {
        error: err.message,
        payload: redactSensitiveFields(payload),
        stack: err.stack,
      });
    } else {
      logger.error(`Failed to push event: ${eventName}`, {
        error: err.message,
      });
    }

    if (env.NODE_ENV === "test" && env.HATCHET_THROW_ON_ERROR) {
      throw err;
    }

    return { error: err, success: false };
  }
};
