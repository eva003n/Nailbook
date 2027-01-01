import { NotificationService } from "@nailbook/core";
import { _config as config } from "../lib/config.js";
import { publishEvent } from "../lib/events.js";
import { log } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { notificationQueue } from "../lib/queues.js";

export const notifications = new NotificationService({
  prisma,
  notificationQueue,
  log: log.child({ module: "notifications" }),
  salonName: config.SALON_NAME,
  webUrl: config.WEB_URL,
  publishEvent,
});
