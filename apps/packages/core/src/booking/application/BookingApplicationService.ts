import type { Database, DatabaseTransaction } from "../../lib/prisma.js";
import { requestRefunds, syncPaymentStatus } from "../../payment/bookingPayments.js";
import {
  findFreeTechnicians, hasFreeChair, loadChairUse, SalonClosedError, type AvailabilityOptions,
} from "../../services/availability.js";
import { bookingRules, depositFor, loadRules, type SalonRules } from "../../services/settings.js";
import { nairobiWeekday } from "../../utils/time.js";
import {
  BookingDomainService,
  BookingMissingError,
  CustomerNotFoundError,
  generateReference,
  RulesNotAcceptedError,
} from "../domain/BookingDomainService.js";
import {
  BookingConflictError,
  isDuplicateReferenceError,
  isOverlapError,
  isRetryableError,
} from "../domain/BookingConflictError.js";
import { BusinessClosedError } from "../domain/BookingPolicy.js";
import type { CancelBookingInput, CreateBookingInput, RescheduleBookingInput } from "../types.js";
import { findExpiredHolds } from "./holds.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MAX_ATTEMPTS = 4;

/**
 * Creates, reschedules and cancels bookings.
 *
 * A booking and its calendar entry are always saved in one transaction. The
 * database refuses the pair if the technician's time overlaps anything else,
 * so two clients can never get the same slot, however close together they ask.
 */
export class BookingApplicationService {
  constructor(private readonly db: Database) {}

  /** @returns the new booking's id */
  async create(input: CreateBookingInput): Promise<string> {
    const serviceIds = [...new Set(input.serviceIds)];
    const start = new Date(input.appointmentAt);
    const [found, customer] = await Promise.all([
      this.db.nailService.findMany({ where: { id: { in: serviceIds } } }),
      this.db.customer.findUnique({ where: { id: input.customerId } }),
    ]);
    if (!customer || customer.deletedAt) throw new CustomerNotFoundError(input.customerId);
    const { durationMinutes, priceKes } = BookingDomainService.totals(serviceIds, found);
    const services = serviceIds.map((id) => found.find((s) => s.id === id)!);
    await this.assertBookableTime(start, durationMinutes);

    const rules = await loadRules(this.db);
    const online = input.actorType === "CUSTOMER";
    // Staff book people they are talking to, so only the website asks for a deposit.
    const depositKes = online && rules.depositsEnabled ? depositFor(priceKes, rules.depositPercent) : 0;
    const policy = bookingRules(rules);
    if (depositKes > 0 && input.acceptedRules !== policy.version) throw new RulesNotAcceptedError();
    const balanceKes = priceKes - depositKes;

    const options = { technicianId: input.technicianId, online, rules, needsChair: services.some((s) => s.category === "PEDICURE") };
    return this.onFreeTechnician(start, durationMinutes, serviceIds, options, async (tx, technicianId) => {
      const booking = await tx.booking.create({
        data: {
          reference: generateReference(),
          customerId: input.customerId,
          appointmentAt: start,
          durationMinutes,
          priceKes,
          notes: input.notes ?? null,
          services: {
            create: services.map((s, position) => ({
              service: { connect: { id: s.id } },
              technician: { connect: { id: technicianId } },
              serviceName: s.name,
              price: s.priceKes,
              durationMin: s.durationMinutes,
              position,
            })),
          },
          source: online ? "WEBSITE" : "STAFF",
          ...(online ? { freeCancelUntil: new Date(start.getTime() - rules.freeCancelHours * HOUR) } : {}),
          ...(depositKes > 0
            ? {
                depositKes,
                holdExpiresAt: new Date(Date.now() + rules.holdMinutes * MINUTE),
                acceptedPolicy: { create: { text: policy.text, values: policy.values } },
              }
            : {}),
          payments: {
            create: depositKes === 0
              ? [{ amountKes: priceKes }]
              : [
                  { kind: "DEPOSIT", amountKes: depositKes },
                  ...(balanceKes > 0 ? [{ kind: "BALANCE" as const, amountKes: balanceKes }] : []),
                ],
          },
          statusHistory: { create: { toStatus: "PENDING", actorType: input.actorType, actorId: input.actorId ?? null } },
          calendarEntries: { create: { technicianId, ...times(start, durationMinutes, rules.cleanUpMinutes) } },
        },
      });
      await audit(tx, booking.id, "booking.created", input, null, { appointmentAt: start.toISOString(), technicianId });
      return booking.id;
    });
  }

  /** Reschedules a booking. The old time stays blocked until the new one is saved. */
  async reschedule(input: RescheduleBookingInput): Promise<string> {
    const booking = await this.load(input.id);
    BookingDomainService.assertOpen(booking.status, "reschedule");
    const start = new Date(input.newAppointmentAt);
    await this.assertBookableTime(start, booking.durationMinutes);

    const entry = booking.calendarEntries[0];
    const technicianId = input.technicianId ?? entry?.technicianId;
    const serviceIds = booking.services.map((s) => s.serviceId);
    const rules = await loadRules(this.db);
    // The free-cancellation limit stays as long before the visit as it was.
    const freeCancelUntil = booking.freeCancelUntil
      ? new Date(start.getTime() - (booking.appointmentAt.getTime() - booking.freeCancelUntil.getTime())) : null;

    return this.onFreeTechnician(
      start, booking.durationMinutes, serviceIds,
      {
        technicianId, excludeBookingId: booking.id, online: input.actorType === "CUSTOMER", rules,
        needsChair: booking.services.some((s) => s.service.category === "PEDICURE"),
      },
      async (tx, newTechnicianId) => {
        // Only if nobody cancelled or rescheduled it since we read it.
        const claimed = await tx.booking.updateMany({
          where: { id: booking.id, status: booking.status, appointmentAt: booking.appointmentAt },
          data: { appointmentAt: start, freeCancelUntil, arrivedAt: null },
        });
        if (claimed.count === 0) throw new BookingConflictError();
        await tx.calendarEntry.updateMany({
          where: { bookingId: booking.id, isActive: true },
          data: { technicianId: newTechnicianId, ...times(start, booking.durationMinutes, rules.cleanUpMinutes) },
        });
        await tx.bookingService.updateMany({ where: { bookingId: booking.id }, data: { technicianId: newTechnicianId } });
        await tx.bookingStatusHistory.create({
          data: {
            bookingId: booking.id, fromStatus: booking.status, toStatus: booking.status,
            actorType: input.actorType, actorId: input.actorId ?? null, reason: input.reason ?? null,
            metadata: { movedFrom: booking.appointmentAt.toISOString(), movedTo: start.toISOString() },
          },
        });
        await audit(tx, booking.id, "booking.moved", input,
          { appointmentAt: booking.appointmentAt.toISOString(), technicianId: entry?.technicianId ?? null },
          { appointmentAt: start.toISOString(), technicianId: newTechnicianId });
        return booking.id;
      },
    );
  }

  /**
   * Cancels a booking. The database frees its time in the same transaction.
   * Money already paid goes on the list of refunds due, unless the client
   * cancelled too late: then the salon keeps the deposit.
   */
  async cancel(input: CancelBookingInput): Promise<string> {
    const booking = await this.load(input.id);
    BookingDomainService.assertOpen(booking.status, "cancel");
    return this.db.$transaction(async (tx) => {
      // The same lock a payment result takes, so money arriving now isn't missed.
      await tx.$queryRaw`SELECT "id" FROM "payments" WHERE "booking_id" = ${booking.id} ORDER BY "id" FOR UPDATE`;
      const claimed = await tx.booking.updateMany({
        where: { id: booking.id, status: booking.status },
        data: { status: "CANCELLED", holdExpiresAt: null },
      });
      if (claimed.count === 0) {
        const current = await tx.booking.findUnique({ where: { id: booking.id } });
        BookingDomainService.assertOpen(current?.status ?? "CANCELLED", "cancel");
        throw new BookingConflictError();
      }
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id, fromStatus: booking.status, toStatus: "CANCELLED",
          actorType: input.actorType, actorId: input.actorId ?? null, reason: input.reason ?? null,
        },
      });
      await audit(tx, booking.id, "booking.cancelled", input, { status: booking.status }, { status: "CANCELLED", reason: input.reason ?? null });

      const deposit = await tx.payment.findFirst({ where: { bookingId: booking.id, kind: "DEPOSIT", status: "SUCCESS" } });
      const tooLate = booking.freeCancelUntil !== null && Date.now() > booking.freeCancelUntil.getTime();
      const keepDeposit = deposit !== null && input.actorType === "CUSTOMER" && tooLate;
      if (keepDeposit) await tx.booking.update({ where: { id: booking.id }, data: { depositKept: true } });
      await requestRefunds(
        tx, booking.id, input.actorType === "CUSTOMER" ? "The client cancelled" : "The salon cancelled", keepDeposit ? ["DEPOSIT"] : [],
      );
      await syncPaymentStatus(tx, booking.id);
      return booking.id;
    });
  }

  /**
   * Frees a time whose deposit wasn't paid. The end of the hold stays on the
   * booking, so a payment that arrives late can bring it back.
   * @returns false when it was paid or cancelled in the meantime
   */
  async releaseHold(id: string, now = new Date()): Promise<boolean> {
    return this.db.$transaction(async (tx) => {
      // The same lock a payment result takes, so the two can't cross.
      await tx.$queryRaw`SELECT "id" FROM "payments" WHERE "booking_id" = ${id} ORDER BY "id" FOR UPDATE`;
      const claimed = await tx.booking.updateMany({
        where: { id, status: "PENDING", holdExpiresAt: { lte: now } }, data: { status: "CANCELLED" },
      });
      if (claimed.count === 0) return false;
      const reason = "The deposit wasn't paid in time";
      await tx.bookingStatusHistory.create({
        data: { bookingId: id, fromStatus: "PENDING", toStatus: "CANCELLED", actorType: "SYSTEM", reason },
      });
      await audit(tx, id, "booking.hold_expired", { actorType: "SYSTEM" }, { status: "PENDING" }, { status: "CANCELLED", reason });
      await syncPaymentStatus(tx, id);
      return true;
    });
  }

  /**
   * Frees every time whose hold has ended.
   * @param ask Finds out what happened to a prompt M-Pesa hasn't answered, and
   * records it. If it can't, the time stays held for a few minutes more.
   * @returns the bookings that were released
   */
  async releaseExpired(ask?: (checkoutRequestId: string) => Promise<void>, now = new Date()): Promise<string[]> {
    const released: string[] = [];
    for (const hold of await findExpiredHolds(this.db, now)) {
      let { canRelease } = hold;
      if (ask && hold.unanswered.length > 0) {
        const answers = await Promise.allSettled(hold.unanswered.map(ask));
        canRelease ||= answers.every((a) => a.status === "fulfilled");
      }
      if (canRelease && (await this.releaseHold(hold.bookingId, now))) released.push(hold.bookingId);
    }
    return released;
  }

  // ─── Private ────────────────────────────────────────────────

  private async load(id: string) {
    const booking = await this.db.booking.findUnique({
      where: { id },
      include: {
        services: { orderBy: { position: "asc" }, include: { service: { select: { category: true } } } },
        calendarEntries: { where: { isActive: true } },
      },
    });
    if (!booking || booking.deletedAt) throw new BookingMissingError(id);
    return booking;
  }

  private async assertBookableTime(start: Date, minutes: number) {
    const hours = Number.isNaN(start.getTime())
      ? null
      : await this.db.businessHours.findUnique({ where: { dayOfWeek: nairobiWeekday(start) } });
    BookingDomainService.assertBookableTime(start, minutes, hours);
  }

  /**
   * Runs `save` for a free technician, lightest day first. If the database
   * says that technician was taken a moment ago, the next one is tried.
   */
  private async onFreeTechnician<T>(
    start: Date,
    minutes: number,
    serviceIds: string[],
    options: AvailabilityOptions & { rules: SalonRules; needsChair: boolean },
    save: (tx: DatabaseTransaction, technicianId: string) => Promise<T>,
  ): Promise<T> {
    // So a stopped worker can't leave a time stuck.
    await this.releaseExpired();
    const { pedicureChairs, cleanUpMinutes } = options.rules;
    let technicians;
    try {
      technicians = await findFreeTechnicians(this.db, start, minutes, serviceIds, options);
    } catch (error) {
      if (error instanceof SalonClosedError) throw new BusinessClosedError();
      throw error;
    }

    for (const technician of technicians) {
      try {
        return await saveWithTechnician(this.db, technician.id, async (tx) => {
          if (options.needsChair && pedicureChairs !== null) {
            const busyUntil = new Date(start.getTime() + (minutes + cleanUpMinutes) * MINUTE);
            await assertChairFree(tx, pedicureChairs, start, busyUntil, options.excludeBookingId);
          }
          return save(tx, technician.id);
        });
      } catch (error) {
        if (!isOverlapError(error)) throw error;
      }
    }
    throw new BookingConflictError();
  }
}

/** Saves something in one technician's calendar, trying again when the database asks for it. */
export async function saveWithTechnician<T>(db: Database, technicianId: string, save: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        // Queue behind anyone else booking this technician. This only avoids
        // deadlocks: the exclusion constraint is what prevents the overlap.
        await tx.$queryRaw`SELECT "id" FROM "technicians" WHERE "id" = ${technicianId} FOR NO KEY UPDATE`;
        return save(tx);
      }, { maxWait: 15_000, timeout: 20_000 });
    } catch (error) {
      if (attempt < MAX_ATTEMPTS && (isRetryableError(error) || isDuplicateReferenceError(error))) continue;
      throw error;
    }
  }
}

/**
 * The database can't count chairs by itself, so everyone booking a pedicure
 * queues on one lock, which is released when the booking is saved.
 */
export async function assertChairFree(tx: DatabaseTransaction, chairs: number, start: Date, busyUntil: Date, excludeBookingId?: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('nailbook.pedicure_chairs'))`;
  const inUse = await loadChairUse(tx, start, busyUntil, excludeBookingId);
  if (!hasFreeChair(inUse, chairs, { start: start.getTime(), end: busyUntil.getTime() })) throw new BookingConflictError();
}

export function times(start: Date, minutes: number, cleanUpMinutes: number) {
  const endsAt = new Date(start.getTime() + minutes * MINUTE);
  return { startsAt: start, endsAt, busyUntil: new Date(endsAt.getTime() + cleanUpMinutes * MINUTE) };
}

type AuditValue = Record<string, string | null>;

export async function audit(
  tx: DatabaseTransaction,
  bookingId: string,
  action: string,
  actor: { actorType: string; actorId?: string | undefined },
  before: AuditValue | null,
  after: AuditValue,
) {
  await tx.auditLog.create({
    data: {
      entityType: "Booking", entityId: bookingId, action,
      actorType: actor.actorType, actorId: actor.actorId ?? null,
      ...(before ? { before } : {}), after,
    },
  });
}
