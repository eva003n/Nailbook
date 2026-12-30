import {
  BookingApplicationService, currentPayment, loadRules, nairobiDate, nairobiDayBounds, syncPaymentStatus, type ActorType, type DatabaseTransaction,
} from "@nailbook/core";
import { prisma, type Prisma } from "../../../shared/lib/index.js";
import { publishEvent } from "../../../shared/lib/events.js";
import {
  BookingNotFoundError,
  ConflictError,
  ForbiddenError,
  InvalidStatusTransitionError,
  UnprocessableError,
} from "../../../shared/types/errors.js";
import { parseCsvFilter, parseSort } from "../../../shared/utils/pagination.js";
import { notifications } from "../notifications/notifications.service.js";
import { ownBookings, type Viewer } from "./bookings.access.js";
import { clientOf, WALK_IN_CONTACT } from "./bookings.client.js";
import { translateBookingError } from "./bookings.errors.js";

/** Who did something, for the history, the audit log and alerts. */
export interface Actor {
  type: ActorType;
  id?: string | undefined;
}

/** Confirmed bookings. RESCHEDULED only exists on bookings rescheduled before this release. */
const CONFIRMED = ["APPROVED", "RESCHEDULED"] as const;

export const BOOKING_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true, email: true } },
  walkIn: WALK_IN_CONTACT,
  approvedBy: { select: { id: true, name: true } },
  payments: true,
  refunds: { orderBy: { createdAt: "asc" } },
  acceptedPolicy: { select: { text: true, acceptedAt: true } },
  statusHistory: { orderBy: { createdAt: "asc" } },
  notifications: {
    where: { recipientType: "CLIENT" },
    select: { id: true, type: true, channel: true, status: true, scheduledAt: true, sentAt: true, lastError: true },
    orderBy: { createdAt: "asc" },
  },
  services: {
    include: {
      service: { select: { id: true, name: true, category: true, durationMinutes: true, priceKes: true } },
      technician: { select: { id: true, name: true } },
    },
    orderBy: { position: "asc" },
  },
} as const satisfies Prisma.BookingInclude;

type Row = Prisma.BookingGetPayload<{ include: typeof BOOKING_INCLUDE }>;

/** Adds the one payment that matters now, and whether someone must decide today. */
export const withPayment = ({ walkIn, ...booking }: Row) => ({
  ...booking,
  customer: clientOf({ customer: booking.customer, walkIn }),
  payment: currentPayment(booking.payments, booking.status),
  /** The client paid and is coming today, but nobody has approved it */
  approvalUrgent: booking.status === "PENDING" && booking.depositKes > 0 && booking.holdExpiresAt === null
    && nairobiDate(booking.appointmentAt) <= nairobiDate(),
});

const bookings = new BookingApplicationService(prisma);
/** A visit that ends early frees the rest of its time, after the clean-up. */
async function freeRestOfVisit(tx: DatabaseTransaction, bookingId: string, finishedAt: Date): Promise<void> {
  const { cleanUpMinutes } = await loadRules(tx);
  await tx.calendarEntry.updateMany({
    where: { bookingId, isActive: true, startsAt: { lt: finishedAt }, endsAt: { gt: finishedAt } },
    data: { endsAt: finishedAt, busyUntil: new Date(finishedAt.getTime() + cleanUpMinutes * 60_000) },
  });
}

/** How long after the start a visit may be marked as missed. The client has 15 minutes' grace before that. */
const NO_SHOW_AFTER_MS = 30 * 60_000;

interface ListFilters {
  viewer: Viewer;
  page: number;
  limit: number;
  status: string | undefined;
  paymentStatus: string | undefined;
  /** Website bookings whose deposit isn't paid yet: only these, or everything else */
  awaitingDeposit: boolean | undefined;
  customerId: string | undefined;
  serviceId: string | undefined;
  technicianId: string | undefined;
  search: string | undefined;
  date: string | undefined;
  from: string | undefined;
  to: string | undefined;
  sort: string | undefined;
}

export const bookingsService = {
  async list(filters: ListFilters) {
    const { page, limit, customerId, serviceId, technicianId, search, date, from, to } = filters;
    const status = parseCsvFilter(filters.status);
    const paymentStatus = parseCsvFilter(filters.paymentStatus);

    const appointmentAt: Prisma.DateTimeFilter = {};
    if (date) {
      const { start, end } = nairobiDayBounds(date);
      appointmentAt.gte = start;
      appointmentAt.lt = end;
    }
    if (from) appointmentAt.gte = new Date(from);
    if (to) appointmentAt.lte = new Date(to);

    const every: Prisma.BookingWhereInput[] = [
      ...(serviceId ? [{ services: { some: { serviceId } } }] : []),
      ...(technicianId ? [{ services: { some: { technicianId } } }] : []),
      ...(customerId ? [{ customerId }, ownBookings(filters.viewer)] : []),
    ];
    const where: Prisma.BookingWhereInput = {
      deletedAt: null,
      ...(status ? { status: { in: status as Prisma.EnumBookingStatusFilter["in"] & string[] } } : {}),
      ...(paymentStatus ? { paymentStatus: { in: paymentStatus as Prisma.EnumPaymentStatusFilter["in"] & string[] } } : {}),
      ...(filters.awaitingDeposit === undefined ? {} : { holdExpiresAt: filters.awaitingDeposit ? { not: null } : null }),
      ...(Object.keys(appointmentAt).length ? { appointmentAt } : {}),
      ...(every.length ? { AND: every } : {}),
      ...(search
        ? {
            OR: [
              { reference: { contains: search, mode: "insensitive" } },
              // A match would give away who the client is, so only among bookings the viewer may see in full.
              { AND: [ownBookings(filters.viewer), { customer: { name: { contains: search, mode: "insensitive" } } }] },
              { AND: [ownBookings(filters.viewer), { walkIn: { name: { contains: search, mode: "insensitive" } } }] },
              { AND: [ownBookings(filters.viewer), { customer: { phone: { contains: search.replace(/^\+|^0/, "") } } }] },
            ],
          }
        : {}),
    };
    const { orderBy } = parseSort(filters.sort, ["appointmentAt", "createdAt"], "appointmentAt:desc");

    const [rows, total] = await Promise.all([
      prisma.booking.findMany({ where, include: BOOKING_INCLUDE, orderBy, skip: (page - 1) * limit, take: limit }),
      prisma.booking.count({ where }),
    ]);
    return { bookings: rows.map(withPayment), total, page, limit };
  },

  async getById(id: string) {
    const booking = await prisma.booking.findUnique({ where: { id }, include: BOOKING_INCLUDE });
    if (!booking || booking.deletedAt) throw new BookingNotFoundError();
    return withPayment(booking);
  },

  async getByReference(reference: string) {
    const booking = await prisma.booking.findUnique({ where: { reference }, include: BOOKING_INCLUDE });
    if (!booking || booking.deletedAt) throw new BookingNotFoundError(reference);
    return withPayment(booking);
  },

  async getTodayBookings() {
    const { start, end } = nairobiDayBounds();
    const rows = await prisma.booking.findMany({
      where: { deletedAt: null, appointmentAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "NO_SHOW"] } },
      include: BOOKING_INCLUDE,
      orderBy: { appointmentAt: "asc" },
    });
    return rows.map(withPayment);
  },

  async create(input: {
    customerId: string;
    serviceIds: string[];
    appointmentAt: string;
    technicianId?: string | undefined;
    notes?: string | undefined;
    acceptedRules?: string | undefined;
    actor: Actor;
  }) {
    const id = await bookings
      .create({ ...input, actorType: input.actor.type, actorId: input.actor.id })
      .catch(translateBookingError);
    const booking = await this.getById(id);
    // Staff hear about a booking that needs a deposit once it is paid.
    if (!booking.holdExpiresAt) await notifications.notify("BOOKING_CREATED", id, { exceptUserId: input.actor.id });
    await publishEvent("booking.created", { bookingId: id });
    return booking;
  },

  async approve(id: string, actor: Actor) {
    await this.changeStatus({
      id, action: "approve", from: ["PENDING"], to: "APPROVED", actor,
      data: { holdExpiresAt: null, ...(actor.id ? { approvedById: actor.id } : {}) },
    });
    await notifications.notify("BOOKING_CONFIRMED", id, { exceptUserId: actor.id });
    await notifications.syncReminders(id);
    await publishEvent("booking.approved", { bookingId: id });
    return this.getById(id);
  },

  async cancel(id: string, actor: Actor, reason?: string) {
    await bookings.cancel({ id, actorType: actor.type, actorId: actor.id, reason }).catch(translateBookingError);
    await notifications.syncReminders(id);
    await notifications.notify("BOOKING_CANCELLED", id, { reason, exceptUserId: actor.id });
    const due = await prisma.refund.aggregate({ where: { bookingId: id, status: "DUE" }, _sum: { amountKes: true } });
    if (due._sum.amountKes) await notifications.notify("REFUND_DUE", id, { amountKes: due._sum.amountKes, exceptUserId: actor.id });
    await publishEvent("booking.cancelled", { bookingId: id });
    return this.getById(id);
  },

  async reschedule(
    id: string,
    input: { appointmentAt: string; technicianId?: string | undefined; reason?: string | undefined },
    actor: Actor,
  ) {
    const before = await this.getById(id);
    await bookings
      .reschedule({
        id, newAppointmentAt: input.appointmentAt, technicianId: input.technicianId, reason: input.reason,
        actorType: actor.type, actorId: actor.id,
      })
      .catch(translateBookingError);
    await notifications.syncReminders(id);
    await notifications.notify("BOOKING_RESCHEDULED", id, {
      discriminator: String(Date.now()), exceptUserId: actor.id,
      movedFrom: { technicianId: before.services[0]?.technician?.id ?? null, appointmentAt: before.appointmentAt },
    });
    await publishEvent("booking.rescheduled", { bookingId: id });
    return this.getById(id);
  },

  async markCompleted(id: string, actor: Actor) {
    const { appointmentAt } = await this.getById(id);
    const isToday = nairobiDate(appointmentAt) === nairobiDate();
    // Marked done on a later day, we don't know when it really ended.
    await this.changeStatus({ id, action: "complete", from: CONFIRMED, to: "COMPLETED", actor, ...(isToday ? { data: { finishedAt: new Date() } } : {}) });
    await notifications.syncReminders(id);
    await publishEvent("booking.updated", { bookingId: id });
    return this.getById(id);
  },

  /** Notes that a booked client came, so they no longer show as late. */
  async markArrived(id: string, actor: Actor) {
    const { status, appointmentAt, arrivedAt } = await this.getById(id);
    if (!(CONFIRMED as readonly string[]).includes(status)) throw new InvalidStatusTransitionError(status, "mark a client as here for");
    if (nairobiDate(appointmentAt) !== nairobiDate()) {
      throw new UnprocessableError("NOT_TODAY", "You can only mark a client as here on the day of their visit");
    }
    if (!arrivedAt) {
      await prisma.$transaction(async (tx) => {
        const now = new Date();
        const { count } = await tx.booking.updateMany({
          where: { id, arrivedAt: null, status: { in: [...CONFIRMED] }, deletedAt: null }, data: { arrivedAt: now },
        });
        if (count === 0) return; // someone else marked it first
        await tx.auditLog.create({
          data: {
            entityType: "Booking", entityId: id, action: "booking.arrived", actorType: actor.type, actorId: actor.id ?? null,
            after: { arrivedAt: now.toISOString() },
          },
        });
      });
      await publishEvent("booking.updated", { bookingId: id });
    }
    return this.getById(id);
  },

  /** Tells a client their visit will start late. The same delay isn't sent twice. */
  async tellDelay(id: string, minutes: number, actor: Actor) {
    const { status, appointmentAt } = await this.getById(id);
    if (!(CONFIRMED as readonly string[]).includes(status)) throw new InvalidStatusTransitionError(status, "send a delay for");
    if (nairobiDate(appointmentAt) !== nairobiDate()) {
      throw new UnprocessableError("NOT_TODAY", "You can only tell clients about a delay on the day of their visit");
    }
    await notifications.notify("BOOKING_DELAYED", id, { delayMinutes: minutes, discriminator: String(minutes), exceptUserId: actor.id });
    return this.getById(id);
  },

  /** The payment keeps its own status: a no-show who already paid has still paid, and the salon keeps the deposit. */
  async markMissed(id: string, actor: Actor, reason?: string) {
    const { appointmentAt } = await this.getById(id);
    if (appointmentAt.getTime() + NO_SHOW_AFTER_MS > Date.now()) {
      throw new UnprocessableError("INVALID_TRANSITION", "Wait until 30 minutes after the start before marking a no-show");
    }
    await this.changeStatus({ id, action: "mark as no-show", from: CONFIRMED, to: "NO_SHOW", actor, reason });
    await notifications.syncReminders(id);
    await publishEvent("booking.updated", { bookingId: id });
    return this.getById(id);
  },

  /** Cash received by the owner or front desk, or a payment in review, which only the owner may settle. */
  async markPaid(id: string, { userId, role }: Viewer) {
    const booking = await this.getById(id);
    if (![...CONFIRMED, "COMPLETED"].includes(booking.status)) {
      throw new InvalidStatusTransitionError(booking.status, "mark as paid");
    }
    const received = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "payments" WHERE "booking_id" = ${id} ORDER BY "id" FOR UPDATE`;
      const payments = await tx.payment.findMany({ where: { bookingId: id } });
      const inReview = payments.filter((p) => p.status === "IN_REVIEW");
      if (inReview.length > 0 && role !== "OWNER") throw new ForbiddenError("Only the owner can settle a payment in review");
      // A payment in review is settled by itself. Otherwise the client pays everything still open.
      const open = inReview.length > 0 ? inReview : payments.filter((p) => p.status !== "SUCCESS" && p.status !== "REFUNDED");
      if (payments.length > 0 && open.length === 0) throw new ConflictError("ALREADY_PAID", "This booking is already paid");
      if (payments.length === 0) open.push(await tx.payment.create({ data: { bookingId: id, amountKes: booking.priceKes } }));

      for (const payment of open) {
        const method = payment.mpesaReceiptNumber ? "MPESA" : "CASH";
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: "SUCCESS", failureReason: null, completedAt: payment.completedAt ?? new Date(), metadata: { method, recordedBy: userId } },
        });
        await tx.auditLog.create({
          data: {
            entityType: "Payment", entityId: payment.id, action: "payment.recorded", actorType: role === "OWNER" ? "OWNER" : "STAFF", actorId: userId,
            before: { status: payment.status }, after: { status: "SUCCESS", method },
          },
        });
      }
      await syncPaymentStatus(tx, id);
      return open.reduce((sum, p) => sum + p.amountKes, 0);
    });
    await notifications.notify("PAYMENT_RECEIVED", id, { amountKes: received, exceptUserId: userId });
    await publishEvent("payment.completed", { bookingId: id });
    return this.getById(id);
  },

  async updateNotes(id: string, notes: string | null) {
    await this.getById(id);
    return withPayment(await prisma.booking.update({ where: { id }, data: { notes }, include: BOOKING_INCLUDE }));
  },

  /** Hides a booking. The database frees its time. */
  async softDelete(id: string, userId: string) {
    const booking = await this.getById(id);
    if (booking.payments.some((p) => ["SUCCESS", "REFUNDED", "IN_REVIEW"].includes(p.status))) {
      throw new InvalidStatusTransitionError(booking.status, "delete");
    }
    await prisma.$transaction([
      prisma.booking.update({ where: { id }, data: { deletedAt: new Date() } }),
      prisma.auditLog.create({
        data: { entityType: "Booking", entityId: id, action: "booking.deleted", actorType: "OWNER", actorId: userId },
      }),
    ]);
    await notifications.syncReminders(id);
    await publishEvent("booking.updated", { bookingId: id });
  },

  /** Status, history and audit log together. Fails if someone else changed the booking first. */
  async changeStatus(change: {
    id: string;
    action: string;
    from: readonly string[];
    to: "APPROVED" | "COMPLETED" | "NO_SHOW";
    actor: Actor;
    reason?: string | undefined;
    data?: { approvedById?: string; holdExpiresAt?: null; finishedAt?: Date };
  }) {
    const { id, action, from, to, actor, reason, data } = change;
    const { status } = await this.getById(id);
    if (!from.includes(status)) throw new InvalidStatusTransitionError(status, action);
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.booking.updateMany({ where: { id, status, deletedAt: null }, data: { status: to, ...data } });
      if (claimed.count === 0) {
        const current = await tx.booking.findUnique({ where: { id }, select: { status: true } });
        throw new InvalidStatusTransitionError(current?.status ?? status, action);
      }
      if (data?.finishedAt) await freeRestOfVisit(tx, id, data.finishedAt);
      if (to === "NO_SHOW") {
        await tx.booking.updateMany({
          where: { id, payments: { some: { kind: "DEPOSIT", status: "SUCCESS" } } }, data: { depositKept: true },
        });
        await syncPaymentStatus(tx, id);
      }
      await tx.bookingStatusHistory.create({
        data: { bookingId: id, fromStatus: status, toStatus: to, actorType: actor.type, actorId: actor.id ?? null, reason: reason ?? null },
      });
      await tx.auditLog.create({
        data: {
          entityType: "Booking", entityId: id, action: `booking.${to.toLowerCase()}`, actorType: actor.type, actorId: actor.id ?? null,
          before: { status }, after: { status: to },
        },
      });
    });
  },
};

