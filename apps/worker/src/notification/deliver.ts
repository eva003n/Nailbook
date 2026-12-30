import type { NotificationContent } from "@nailbook/core";
import { log as logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { DeliveryError } from "./delivery.js";
import { sendEmail } from "./processors/email.processor.js";
import { sendPush } from "./processors/push-sender.js";
import { sendSms } from "./processors/sms.processor.js";

const log = logger.child({ module: "notifications" });
const WAITING = ["PENDING", "SCHEDULED", "QUEUED", "PROCESSING"];

/**
 * Sends one saved notification. It is marked SENT only after a provider
 * accepted it. Throws only when trying again makes sense.
 */
export async function deliver(notificationId: string, isLastAttempt: boolean): Promise<void> {
  const n = await prisma.notification.findUnique({ where: { id: notificationId }, include: { booking: true, walkIn: true } });
  if (!n || !WAITING.includes(n.status)) return;

  if (!isStillTrue(n)) {
    await prisma.notification.update({ where: { id: n.id }, data: { status: "CANCELLED" } });
    return;
  }

  const content = n.payload as unknown as NotificationContent;
  let providerId: string | null = null;
  try {
    if (n.walkIn) {
      if (!n.walkIn.phone) throw new DeliveryError("They didn't give a phone number", false);
      providerId = await sendSms(n.walkIn.phone, content.text);
    } else if (n.channel === "SMS" || n.channel === "EMAIL") {
      const client = await prisma.customer.findUnique({ where: { id: n.recipientId } });
      if (!client || client.deletedAt) throw new DeliveryError("Client no longer exists", false);
      if (n.channel === "SMS") providerId = await sendSms(client.phone, content.text);
      else if (!client.email) throw new DeliveryError("Client has no email address", false);
      else {
        await sendEmail({
          to: client.email, subject: content.subject ?? "Your booking", text: content.text, html: content.html ?? content.text,
        }, n.id);
      }
    } else if (n.channel === "PUSH") {
      await sendPush({ id: n.id, userId: n.recipientId, title: content.subject ?? "Nailbook", body: content.text, bookingId: n.bookingId });
    } else {
      throw new DeliveryError("This channel is no longer used", false);
    }
  } catch (error) {
    const canRetry = !(error instanceof DeliveryError) || error.canRetry;
    const message = error instanceof Error ? error.message : String(error);
    log.warn({ event: "notification.not_sent", notificationId, channel: n.channel, canRetry, error: message }, "Notification not sent");
    const final = !canRetry || isLastAttempt;
    await prisma.notification.update({
      where: { id: n.id },
      data: { lastError: message, ...(final ? { status: "FAILED", failedAt: new Date() } : {}) },
    });
    if (canRetry) throw error;
    return;
  }

  const metadata = (n.metadata ?? {}) as Record<string, string>;
  await prisma.notification.update({
    where: { id: n.id },
    data: {
      status: "SENT", sentAt: new Date(), lastError: null,
      ...(providerId ? { metadata: { ...metadata, providerId } } : {}),
    },
  });
  log.info({ event: "notification.sent", notificationId, channel: n.channel }, "Notification sent");
}

const CONFIRMED = ["APPROVED", "RESCHEDULED"];
/** Client messages that state a time, and the booking statuses they hold for. */
const TIMED: Record<string, string[]> = {
  APPOINTMENT_REMINDER: CONFIRMED,
  BOOKING_CONFIRMED: CONFIRMED,
  BOOKING_RESCHEDULED: ["PENDING", ...CONFIRMED],
};

/** The booking may have been rescheduled or cancelled since the message was written, or before someone tried it again. */
function isStillTrue(n: {
  type: string; channel: string; metadata: unknown; walkIn: { status: string } | null;
  booking: { status: string; appointmentAt: Date; deletedAt: Date | null } | null;
}) {
  if (n.walkIn) return n.walkIn.status === "CALLED"; // they may have started or left since
  const statuses = TIMED[n.type];
  if (!statuses || !n.booking || n.channel === "PUSH") return true;
  const planned = (n.metadata as { appointmentAt?: string } | null)?.appointmentAt;
  return (
    statuses.includes(n.booking.status) &&
    n.booking.deletedAt === null &&
    n.booking.appointmentAt.getTime() > Date.now() &&
    n.booking.appointmentAt.toISOString() === planned
  );
}
