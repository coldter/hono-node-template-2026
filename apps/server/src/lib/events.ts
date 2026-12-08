import { env } from "@/env";
import { createJobEngine } from "@/lib/jobs";
import type { DispatchEventResult, JobDispatchOptions } from "@/lib/jobs";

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

export const jobs = createJobEngine<EventPayloads>({
  concurrency: env.JOBS_WORKER_CONCURRENCY,
  enabled: env.JOBS_ENABLED === true,
  prefix: env.JOBS_QUEUE_PREFIX,
  redisUrl: env.REDIS_URL,
  throwOnError: env.JOBS_THROW_ON_ERROR === true,
});

export const { defineEventJob, isEnabled: isJobsEnabled } = jobs;

export const pushEvent = <K extends keyof EventPayloads>(
  eventName: K,
  payload: EventPayloads[K],
  options?: JobDispatchOptions
): Promise<DispatchEventResult> =>
  jobs.dispatchEvent(eventName, payload, options);
