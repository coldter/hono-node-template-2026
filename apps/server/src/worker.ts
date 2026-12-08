import { jobs } from "@/lib/events";
import { emailNotificationJob } from "@/modules/notifications/jobs/email-notification.job";
import { pushNotificationJob } from "@/modules/notifications/jobs/push-notification.job";
import { userOnboardingJob } from "@/modules/users/jobs";

export const registerJobs = (): void => {
  jobs.register(userOnboardingJob, emailNotificationJob, pushNotificationJob);
};

export const startWorker = async (): Promise<void> => {
  registerJobs();
  await jobs.startWorkers();
};

export const stopWorker = async (): Promise<void> => {
  await jobs.stopWorkers();
};
