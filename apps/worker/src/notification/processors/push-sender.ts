import webpush, { WebPushError } from "web-push";
import { _config as config } from "../../lib/config.js";
import { log as logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { DeliveryError, NotConfiguredError } from "../delivery.js";

const log = logger.child({ module: "push" });

export interface PushMessage {
  id: string;
  userId: string;
  title: string;
  body: string;
  bookingId: string | null;
}

/** Sends to every device the staff member turned notifications on for. */
export async function sendPush(message: PushMessage): Promise<void> {
  if (!config.VAPID_PUBLIC_KEY || !config.VAPID_PRIVATE_KEY || !config.VAPID_SUBJECT) throw new NotConfiguredError("Push");
  const devices = await prisma.pushSubscription.findMany({ where: { userId: message.userId, isActive: true } });
  if (devices.length === 0) throw new DeliveryError("No device has notifications turned on", false);

  const payload = JSON.stringify({
    title: message.title,
    body: message.body,
    icon: "/icons/192.png",
    data: { url: message.bookingId ? `/admin/bookings/${message.bookingId}` : "/admin/walk-ins", notificationId: message.id },
    tag: message.id,
  });

  const results = await Promise.all(devices.map(async (device) => {
    try {
      await webpush.sendNotification(
        { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        payload,
        {
          TTL: 4 * 60 * 60,
          urgency: "high",
          vapidDetails: {
            subject: config.VAPID_SUBJECT, publicKey: config.VAPID_PUBLIC_KEY, privateKey: config.VAPID_PRIVATE_KEY,
          },
        },
      );
      return "sent" as const;
    } catch (error) {
      const status = error instanceof WebPushError ? error.statusCode : undefined;
      log.warn({ event: "push.device_failed", deviceId: device.id, endpoint: truncateEndpoint(device.endpoint), status, error: String(error) }, "Push failed for a device");
      if (status !== 404 && status !== 410) return "failed" as const;
      await prisma.pushSubscription.update({ where: { id: device.id }, data: { isActive: false } });
      return "gone" as const;
    }
  }));

  if (results.includes("sent")) return;
  throw new DeliveryError("Push failed on every device", results.includes("failed"));
}

/** Push endpoints are secrets: log only the host and the last few characters. */
export function truncateEndpoint(endpoint: string): string {
  try {
    const url = new URL(endpoint);
    return `${url.origin}/…${url.pathname.slice(-8)}`;
  } catch {
    return "unknown-endpoint";
  }
}
