/**
 * Background worker entry point.
 *
 * One process runs a BullMQ Worker per queue and registers a single graceful
 * shutdown that drains all of them.
 */

import {
  log,
  notificationQueue,
  paymentQueue,
  prisma,
  redis,
  rootLogger,
} from "./lib/index.js";
import { registerShutdown } from "./lib/shutdown.js";
import { createNotificationWorker } from "./notification/worker.js";
import { createPaymentWorker } from "./payment/worker.js";
import { createServer } from "http";
import { JOB_NAMES } from "@nailbook/core";

const workers = [
  createPaymentWorker(),
  createNotificationWorker(),
];

registerShutdown({
  workers,
  queues: [paymentQueue, notificationQueue],
  redis,
  prisma,
  logger: rootLogger,
});

// Chase unanswered M-Pesa prompts every 10 minutes.
await paymentQueue.upsertJobScheduler(JOB_NAMES.STK_RECONCILIATION, { every: 10 * 60 * 1000 }, { name: JOB_NAMES.STK_RECONCILIATION });

// Every minute: free unpaid times and chase paid bookings waiting for approval.
await notificationQueue.upsertJobScheduler(JOB_NAMES.BOOKING_CHECKS, { every: 60 * 1000 }, {
  name: JOB_NAMES.BOOKING_CHECKS, opts: { removeOnComplete: true, removeOnFail: 50 },
});

// Deployment purposes only: Render only allows web services on free trier not private ones
createServer((req, res) => {
  res.end("")
}).listen(3000, () => {
  log.info({
    event: "worker.process.started",
    workers: workers.map((w) => w.name),
    pid: process.pid,
  });
})