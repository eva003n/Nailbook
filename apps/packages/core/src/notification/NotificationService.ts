/**
 * Records and queues every message about a booking. Used by the API and the
 * worker. A failed message never undoes a booking or payment.
 */
import type { Queue } from "bullmq";
import type { Logger } from "pino";
import { JOB_NAMES } from "../constants.js";
import type { Database } from "../lib/prisma.js";
import type { NotificationContent, NotificationJobData } from "../types.js";
import { currentPayment } from "../payment/bookingPayments.js";
import { nairobiTime } from "../utils/time.js";
import { CLIENT_EMAILS, CLIENT_SMS, reassignedAlert, reminderSms, STAFF_ALERTS, turnSms, type BookingEvent, type MessageContext } from "./messages.js";

const HOUR = 60 * 60 * 1000;
/** The front desk handles bookings, but payments are the owner's business. */
const FOR_FRONT_DESK: BookingEvent[] = [
  "BOOKING_CREATED", "BOOKING_CONFIRMED", "BOOKING_CANCELLED", "BOOKING_RESCHEDULED", "DEPOSIT_RECEIVED", "APPROVAL_WAITING",
];
/** The technician hears about their own bookings. */
const FOR_TECHNICIAN: BookingEvent[] = [
  "BOOKING_CREATED", "BOOKING_CONFIRMED", "BOOKING_CANCELLED", "BOOKING_RESCHEDULED", "DEPOSIT_RECEIVED",
];
const EARLIEST_REMINDER = "07:00";
const REMINDERS = [
  { name: "24h", before: 24 * HOUR },
  { name: "1h", before: HOUR },
];

type Channel = "SMS" | "EMAIL" | "PUSH";

interface Message {
  /** What it is about: a booking or a walk-in */
  bookingId?: string;
  walkInId?: string;
  recipientId: string;
  recipientType: "OWNER" | "STAFF" | "CLIENT";
  type: BookingEvent | "APPOINTMENT_REMINDER" | "WALK_IN_TURN";
  channel: Channel;
  key: string;
  content: NotificationContent;
  sendAt?: Date;
  metadata?: Record<string, string>;
}

export interface NotifyOptions {
  /** Makes repeated events of one kind distinct, e.g. each new time after rescheduling */
  discriminator?: string;
  reason?: string | null | undefined;
  /** The person who did this doesn't need an alert about it */
  exceptUserId?: string | undefined;
  /** Who had a rescheduled or reassigned booking, and when, so a technician who lost it is told */
  movedFrom?: { technicianId: string | null; appointmentAt: Date } | undefined;
  delayMinutes?: number | undefined;
  /** The amount this is about, when it isn't the latest payment */
  amountKes?: number | undefined;
}

export class NotificationService {
  constructor(
    private readonly deps: {
      prisma: Database;
      notificationQueue: Queue;
      log: Logger;
      salonName: string;
      webUrl: string;
      /** Tells open staff screens that something changed */
      publishEvent: (event: string, data: Record<string, unknown>) => Promise<void>;
    },
  ) {}

  /** Tell the client (by SMS, and email if we have one) and staff (by push) about something. Never throws. */
  async notify(event: BookingEvent, bookingId: string, options: NotifyOptions = {}): Promise<void> {
    try {
      const booking = await this.loadBooking(bookingId);
      if (!booking) return;
      const { movedFrom } = options;
      const technician = booking.services[0];
      const message: MessageContext = {
        ...this.context(booking, options.reason),
        ...(options.amountKes !== undefined ? { paidKes: options.amountKes } : {}),
        delayMinutes: options.delayMinutes,
        technicianOnly:
          movedFrom !== undefined && technician?.technician != null &&
          movedFrom.technicianId !== technician.technicianId &&
          movedFrom.appointmentAt.getTime() === booking.appointmentAt.getTime(),
      };
      const suffix = options.discriminator ? `.${options.discriminator}` : "";

      const text = CLIENT_SMS[event]?.(message);
      const email = booking.customer?.email ? CLIENT_EMAILS[event]?.(message) : undefined;
      const toClient: Array<[Channel, NotificationContent]> = [
        ...(text ? [["SMS", { text }] as [Channel, NotificationContent]] : []),
        ...(email ? [["EMAIL", email] as [Channel, NotificationContent]] : []),
      ];
      for (const [channel, content] of toClient) {
        if (!booking.customerId) break; // a walk-in we didn't save
        await this.queue({
          bookingId, recipientId: booking.customerId, recipientType: "CLIENT", type: event, channel,
          key: `${bookingId}.${event}.${channel}.${booking.customerId}${suffix}`, content,
          metadata: { appointmentAt: booking.appointmentAt.toISOString() },
        });
      }

      const alert = STAFF_ALERTS[event]?.(message);
      const staff = !alert ? [] : await this.deps.prisma.user.findMany({
        where: {
          isActive: true,
          ...(options.exceptUserId ? { id: { not: options.exceptUserId } } : {}),
          OR: [
            { role: "OWNER" },
            ...(FOR_FRONT_DESK.includes(event) ? [{ role: "RECEPTIONIST" as const }] : []),
            ...(FOR_TECHNICIAN.includes(event) ? [{ technician: { calendarEntries: { some: { bookingId } } } }] : []),
          ],
        },
        select: { id: true, role: true },
      });
      for (const user of staff) {
        if (!alert) break; // only for the type checker: no alert means no staff
        await this.queue({
          bookingId, recipientId: user.id, recipientType: user.role === "OWNER" ? "OWNER" : "STAFF", type: event, channel: "PUSH",
          key: `${bookingId}.${event}.PUSH.${user.id}${suffix}`, content: alert,
        });
      }

      let alerted = staff.length > 0;
      if (movedFrom?.technicianId && movedFrom.technicianId !== technician?.technicianId) {
        const previous = await this.deps.prisma.technician.findUnique({
          where: { id: movedFrom.technicianId }, select: { user: { select: { id: true, role: true, isActive: true } } },
        });
        const user = previous?.user;
        if (user?.isActive && user.id !== options.exceptUserId && !staff.some((s) => s.id === user.id)) {
          await this.queue({
            bookingId, recipientId: user.id, recipientType: user.role === "OWNER" ? "OWNER" : "STAFF", type: event, channel: "PUSH",
            key: `${bookingId}.${event}.PUSH.${user.id}${suffix}`, content: reassignedAlert(message, movedFrom.appointmentAt),
          });
          alerted = true;
        }
      }
      // Only once the alerts are saved, because each screen then asks for its own count.
      if (alerted) await this.deps.publishEvent("notification.new", {});
    } catch (error) {
      this.deps.log.error({ event: "notify.failed", type: event, bookingId, error: String(error) }, "Could not queue notifications");
    }
  }

  /**
   * Make the booking's reminders match its current state: scheduled when it is
   * confirmed, none otherwise. Call after approving, rescheduling or cancelling. Never throws.
   */
  async syncReminders(bookingId: string): Promise<void> {
    try {
      const booking = await this.loadBooking(bookingId);
      if (!booking) return;

      const old = await this.deps.prisma.notification.findMany({
        where: { bookingId, type: "APPOINTMENT_REMINDER", status: { in: ["SCHEDULED", "QUEUED", "PENDING"] } },
        select: { id: true },
      });
      for (const { id } of old) {
        await this.deps.notificationQueue.remove(jobId(id)).catch(() => undefined);
      }
      await this.deps.prisma.notification.updateMany({
        where: { id: { in: old.map((n) => n.id) } },
        data: { status: "CANCELLED" },
      });

      const confirmed = booking.status === "APPROVED" || booking.status === "RESCHEDULED";
      if (!confirmed || booking.deletedAt || !booking.customerId) return;

      const text = reminderSms(this.context(booking));
      for (const reminder of REMINDERS) {
        const sendAt = new Date(booking.appointmentAt.getTime() - reminder.before);
        if (sendAt.getTime() <= Date.now() || nairobiTime(sendAt) < EARLIEST_REMINDER) continue;
        const appointmentAt = booking.appointmentAt.toISOString();
        await this.queue({
          bookingId, recipientId: booking.customerId, recipientType: "CLIENT",
          type: "APPOINTMENT_REMINDER", channel: "SMS",
          key: `${bookingId}.APPOINTMENT_REMINDER.${reminder.name}.${appointmentAt}`,
          content: { text }, sendAt, metadata: { appointmentAt, reminder: reminder.name },
        });
      }
    } catch (error) {
      this.deps.log.error({ event: "reminders.failed", bookingId, error: String(error) }, "Could not update reminders");
    }
  }

  /** Text a waiting walk-in that it is their turn, once. The number is read when it is sent, so it isn't copied here. */
  async notifyTurn(walkInId: string): Promise<void> {
    await this.queue({
      walkInId, recipientId: walkInId, recipientType: "CLIENT", type: "WALK_IN_TURN", channel: "SMS",
      key: `${walkInId}.WALK_IN_TURN.SMS`, content: { text: turnSms(this.deps.salonName) },
    });
  }

  /** Send a failed message again. */
  async retry(notificationId: string): Promise<void> {
    const n = await this.deps.prisma.notification.update({
      where: { id: notificationId },
      data: { status: "QUEUED", lastError: null, failedAt: null },
    });
    await this.deps.notificationQueue.remove(jobId(n.id)).catch(() => undefined);
    await this.enqueue(n.id, n.channel as Channel, 0);
  }

  // ─── Private ────────────────────────────────────────────────

  private loadBooking(id: string) {
    return this.deps.prisma.booking.findUnique({
      where: { id },
      include: {
        customer: true,
        walkIn: { select: { name: true } },
        payments: { orderBy: { completedAt: "desc" } },
        services: { orderBy: { position: "asc" }, include: { technician: { select: { name: true } } } },
      },
    });
  }

  private context(
    booking: NonNullable<Awaited<ReturnType<NotificationService["loadBooking"]>>>,
    reason?: string | null,
  ): MessageContext {
    // The latest money received, or else what is still to be paid.
    const paid = booking.payments.find((p) => p.status === "SUCCESS");
    const payment = paid ?? currentPayment(booking.payments, booking.status);
    return {
      salonName: this.deps.salonName,
      webUrl: this.deps.webUrl.replace(/\/+$/, ""),
      reference: booking.reference,
      customerName: booking.customer?.name ?? booking.walkIn?.name ?? "Walk-in",
      services: booking.services.map((s) => s.serviceName).join(", "),
      technicianName: booking.services[0]?.technician?.name ?? null,
      appointmentAt: booking.appointmentAt,
      amountKes: booking.priceKes,
      paidKes: payment?.amountKes ?? booking.priceKes,
      receiptNumber: payment?.mpesaReceiptNumber ?? null,
      reason,
      approved: booking.status !== "PENDING",
    };
  }

  private async queue(m: Message): Promise<void> {
    const status = m.sendAt ? "SCHEDULED" : "QUEUED";
    const existing = await this.deps.prisma.notification.findUnique({ where: { idempotencyKey: m.key } });
    if (existing && existing.status !== "CANCELLED") return; // already sent or waiting

    const data = {
      payload: { ...m.content }, status, scheduledAt: m.sendAt ?? null, metadata: m.metadata ?? {},
    } as const;
    const row = await this.deps.prisma.notification.upsert({
      where: { idempotencyKey: m.key },
      update: data,
      create: {
        ...data, bookingId: m.bookingId ?? null, walkInId: m.walkInId ?? null, recipientId: m.recipientId, recipientType: m.recipientType,
        type: m.type, channel: m.channel, idempotencyKey: m.key, correlationId: m.bookingId ?? m.walkInId ?? null,
      },
    });
    try {
      await this.enqueue(row.id, m.channel, m.sendAt ? m.sendAt.getTime() - Date.now() : 0);
    } catch (error) {
      await this.deps.prisma.notification.update({
        where: { id: row.id },
        data: { status: "FAILED", failedAt: new Date(), lastError: "Could not reach the message queue" },
      });
      throw error;
    }
  }

  private async enqueue(id: string, channel: Channel, delay: number) {
    const name = { SMS: JOB_NAMES.SMS, EMAIL: JOB_NAMES.EMAIL, PUSH: JOB_NAMES.PUSH_NOTIFICATION }[channel];
    await this.deps.notificationQueue.add(name, { notificationId: id } satisfies NotificationJobData, {
      jobId: jobId(id), delay: Math.max(0, delay),
    });
  }
}

const jobId = (notificationId: string) => `notification.${notificationId}`;
