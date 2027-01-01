import { NotificationService } from "@nailbook/core";
import { _config, logger, notificationQueue, prisma } from "../../../shared/lib/index.js";
import { publishEvent } from "../../../shared/lib/events.js";

export const notifications = new NotificationService({
  prisma,
  notificationQueue,
  log: logger.child({ module: "notifications.service" }),
  salonName: _config.SALON_NAME,
  webUrl: _config.WEB_URL,
  publishEvent,
});
