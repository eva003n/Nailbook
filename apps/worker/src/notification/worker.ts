/** Notification worker: SMS reminders, client emails and staff push alerts. */
import { createWorker, JOB_NAMES, Queue_Names, type NotificationJobData } from "@nailbook/core";
import { bullConnection, log as rootLog, QUEUE_KEY_PREFIX } from "../lib/index.js";
import { runBookingChecks } from "../booking/checks.js";
import { deliver } from "./deliver.js";

const log = rootLog.child({ module: "worker:notifications" });

/** Creates the worker and starts it consuming. Shutdown is handled in index.ts. */
export function createNotificationWorker() {
  return createWorker<NotificationJobData>(
    {
      queueName: Queue_Names.NOTIFICATIONS,
      prefix: QUEUE_KEY_PREFIX + Queue_Names.NOTIFICATIONS,
      workerName: "notification",
      concurrency: 5,
    },
    async (job) => {
      // Here and not with payments, where a limit on M-Pesa calls would hold it up.
      if (job.name === JOB_NAMES.BOOKING_CHECKS) return runBookingChecks();
      if (!job.data.notificationId) return; // left over from before this release
      await deliver(job.data.notificationId, job.attemptsMade + 1 >= (job.opts.attempts ?? 1));
    },
    bullConnection,
    log,
  );
}
