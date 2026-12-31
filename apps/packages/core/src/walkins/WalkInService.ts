/**
 * Walk-ins: people who come without a booking (FR-WK-01 to 14).
 *
 * Waiting never holds a technician's time. Starting creates a normal booking,
 * so the same database rule that stops double bookings protects it.
 */
import { assertChairFree, audit, saveWithTechnician, times } from "../booking/application/BookingApplicationService.js";
import { BookingConflictError, isOverlapError } from "../booking/domain/BookingConflictError.js";
import { BookingDomainService, generateReference } from "../booking/domain/BookingDomainService.js";
import type { ActorType } from "../booking/types.js";
import type { Database, DatabaseTransaction } from "../lib/prisma.js";
import { loadChairUse, loadTechnicianDays, SalonClosedError, type TechnicianDay } from "../services/availability.js";
import { loadRules } from "../services/settings.js";
import { nairobiDate, nairobiDayBounds } from "../utils/time.js";
import {
  bestTurn, canTake, earliestStart, fitsAt, nextGap, planQueue, roundUpWait, whoWouldWait,
  type QueuePerson, type QueueTechnician, type Salon, type Turn,
} from "./queue.js";

const MINUTE = 60_000;
const ON_THE_LIST = ["WAITING", "CALLED"] as const;

export type WalkInWhy = "ASKED_FOR" | "COULD_NOT" | "OTHER";
export type WalkInLeft = "TOO_LONG" | "NO_ANSWER" | "OTHER";

export interface NewWalkIn {
  serviceIds: string[];
  name?: string | undefined;
  phone?: string | undefined;
  /** Set when they agreed to be saved */
  customerId?: string | undefined;
}

export interface WalkInActor {
  type: ActorType;
  id: string;
}

/** Who takes them, when it isn't the app's suggestion. */
export interface WalkInChoice {
  technicianId?: string | undefined;
  why?: WalkInWhy | undefined;
}

export class WalkInNotWaitingError extends Error {
  constructor() {
    super("This person is no longer on the waiting list");
    this.name = "WalkInNotWaitingError";
  }
}

export class WalkInCannotStartError extends Error {
  constructor() {
    super("Nobody can take this visit now without delaying a booking");
    this.name = "WalkInCannotStartError";
  }
}

export class WalkInOrderError extends Error {
  constructor(readonly personAhead: string | null) {
    super("Someone ahead would wait longer");
    this.name = "WalkInOrderError";
  }
}

export class WalkInWhyMissingError extends Error {
  constructor() {
    super("Say why someone else takes them");
    this.name = "WalkInWhyMissingError";
  }
}

const SERVICES = { orderBy: { position: "asc" }, include: { service: true } } as const;

export class WalkInService {
  constructor(private readonly db: Database) {}

  /** Who is waiting today, and whose turn comes when. */
  async queue(now = new Date(), withoutBookingId?: string) {
    const [salon, rows] = await Promise.all([this.loadSalon(now, withoutBookingId), this.loadWaiting(now)]);
    const people = rows.map(toPerson);
    const { turns, after } = planQueue(people, salon);
    return { salon, rows, people, turns, after };
  }

  /** What to tell someone who wants these services: who could take them, and when. */
  async options(serviceIds: string[], now = new Date()) {
    const { minutes, priceKes, person } = await this.newPerson(serviceIds);
    const { salon, rows, turns, after } = await this.queue(now);
    const suggested = bestTurn(person, after);
    const technicians = after.technicians.filter((t) => canTake(t, person)).map((t) => {
      const start = earliestStart(t, person, after);
      const today = salon.technicians.find((s) => s.id === t.id) ?? t;
      const gap = nextGap(today, salon.now);
      // Someone ahead is due in the time that looks free.
      const ahead = gap && rows.find((r) => {
        const turn = turns.get(r.id);
        return turn?.technicianId === t.id && turn.start >= gap.from && turn.start < gap.until;
      });
      const opening = start === null ? null : nextGap(t, start);
      return {
        id: t.id,
        name: t.name,
        /** When they could start this visit, or null when there is no time today */
        start: start === null ? null : shownStart(start, salon.now),
        canStartNow: start !== null && start <= salon.now,
        /** What ends the time it would start in */
        until: opening && { at: new Date(opening.until), closes: opening.closes },
        gap: gap && { from: new Date(gap.from), until: new Date(gap.until), closes: gap.closes },
        ahead: ahead ? { name: ahead.name } : null,
        closes: new Date(t.closes),
      };
    });
    return {
      minutes,
      priceKes,
      cleanUpMinutes: salon.cleanUpMinutes,
      waiting: rows.length,
      isOpen: salon.technicians.length > 0,
      suggestedId: suggested?.technicianId ?? null,
      technicians,
    };
  }

  /** What a no-show would free: until when, and who is waiting that fits. Null when it has no time to free. */
  async ifFreed(bookingId: string, now = new Date()) {
    const entry = await this.db.calendarEntry.findFirst({ where: { bookingId, isActive: true } });
    if (!entry) return null;
    const { salon, rows, people, turns } = await this.queue(now, bookingId);
    const technician = salon.technicians.find((t) => t.id === entry.technicianId);
    const gap = technician ? nextGap(technician, salon.now) : null;
    const index = rows.findIndex((r) => {
      const turn = turns.get(r.id);
      return turn?.technicianId === entry.technicianId && turn.start <= salon.now;
    });
    const row = rows[index];
    return {
      free: gap && gap.from <= salon.now ? { until: new Date(gap.until), closes: gap.closes } : null,
      next: row ? {
        id: row.id, name: row.name, services: row.services.map((s) => s.service.name),
        doneAt: new Date(salon.now + people[index]!.minutes * MINUTE),
      } : null,
    };
  }

  /** Puts someone on the waiting list. @returns the new walk-in's id */
  async wait(input: NewWalkIn, choice: WalkInChoice, actor: WalkInActor, now = new Date()): Promise<string> {
    const { person, serviceIds } = await this.newPerson(input.serviceIds);
    const { after } = await this.queue(now);
    const suggested = bestTurn(person, after);
    const isOther = choice.technicianId !== undefined && choice.technicianId !== suggested?.technicianId;
    if (isOther && !choice.why) throw new WalkInWhyMissingError();
    const askedForId = isOther ? choice.technicianId! : null;
    const turn = askedForId ? bestTurn({ ...person, askedForId }, after) : suggested;
    // No time left today: staff can book another day instead.
    if (!turn) throw new WalkInCannotStartError();
    const row = await this.db.walkIn.create({
      data: {
        ...details(input, serviceIds, actor), cameAt: now, askedForId,
        suggestedId: suggested?.technicianId ?? null, choiceWhy: isOther ? choice.why! : null,
        firstToldFor: shownStart(turn.start, minuteOf(now)),
      },
    });
    await this.syncTurns(now);
    return row.id;
  }

  /** Counts someone who heard the wait and went. They never joined the list. */
  async didNotStay(input: NewWalkIn, reason: WalkInLeft, actor: WalkInActor, now = new Date()): Promise<string> {
    const { serviceIds } = await this.newPerson(input.serviceIds);
    // Nobody will call them, so there is no reason to keep who they were.
    const { id } = await this.db.walkIn.create({
      data: { ...details({ serviceIds }, serviceIds, actor), cameAt: now, status: "LEFT", leftAt: now, leftReason: reason },
    });
    return id;
  }

  /** Starts someone who just came. @returns the booking's id */
  async startNew(input: NewWalkIn, choice: WalkInChoice, actor: WalkInActor, now = new Date()): Promise<string> {
    const { person, serviceIds } = await this.newPerson(input.serviceIds);
    const { salon, rows, people, after } = await this.queue(now);
    const { turn, suggestedId, isOther } = this.decide(person, people, bestTurn(person, after), choice, salon, rows);
    return this.save(turn, person, salon, input.customerId, actor, async (tx, bookingId) => {
      await tx.walkIn.create({
        data: {
          ...details(input, serviceIds, actor), cameAt: now, status: "STARTED", bookingId, calledAt: now,
          suggestedId, chosenId: turn.technicianId, choiceWhy: isOther ? choice.why! : null,
        },
      });
    });
  }

  /** Starts someone from the waiting list. @returns the booking's id */
  async start(id: string, choice: WalkInChoice, actor: WalkInActor, now = new Date()): Promise<string> {
    const { salon, rows, people, turns } = await this.queue(now);
    const index = rows.findIndex((r) => r.id === id);
    const row = rows[index];
    const person = people[index];
    if (!row || !person) throw new WalkInNotWaitingError();
    const { turn, suggestedId, isOther } = this.decide(person, people.slice(0, index), turns.get(id) ?? null, choice, salon, rows);
    const bookingId = await this.save(turn, person, salon, row.customerId ?? undefined, actor, async (tx, newBookingId) => {
      const claimed = await tx.walkIn.updateMany({
        where: { id, status: { in: [...ON_THE_LIST] } },
        data: {
          status: "STARTED", bookingId: newBookingId, chosenId: turn.technicianId, calledAt: row.calledAt ?? now,
          // Keep the reason given when they joined, if they were already waiting for this person.
          ...(isOther ? { suggestedId, choiceWhy: choice.why! } : {}),
        },
      });
      if (claimed.count === 0) throw new WalkInNotWaitingError();
    });
    await this.syncTurns(now);
    return bookingId;
  }

  async leave(id: string, reason: WalkInLeft, now = new Date()): Promise<void> {
    const { count } = await this.db.walkIn.updateMany({
      where: { id, status: { in: [...ON_THE_LIST] } }, data: { status: "LEFT", leftAt: now, leftReason: reason },
    });
    if (count === 0) throw new WalkInNotWaitingError();
    await this.syncTurns(now);
  }

  /**
   * Notes since when it has been each person's turn, so staff know how long
   * they haven't answered. @returns true when something changed
   */
  async syncTurns(now = new Date()): Promise<boolean> {
    const { salon, rows, turns } = await this.queue(now);
    let changed = false;
    for (const row of rows) {
      const turn = turns.get(row.id);
      const isTurn = Boolean(turn && turn.start <= salon.now);
      if (isTurn === (row.status === "CALLED")) continue;
      const { count } = await this.db.walkIn.updateMany({
        where: { id: row.id, status: row.status },
        // Someone may have booked the time first. Then it isn't their turn any more.
        data: isTurn ? { status: "CALLED", calledAt: now } : { status: "WAITING", calledAt: null },
      });
      changed ||= count > 0;
    }
    return changed;
  }

  /** After a day ends: nobody stays on its list, and names and numbers are removed (FR-WK-13). */
  async closeDays(now = new Date()): Promise<void> {
    const before = { lt: nairobiDayBounds(nairobiDate(now)).start };
    await this.db.walkIn.updateMany({
      where: { cameAt: before, status: { in: [...ON_THE_LIST] } }, data: { status: "LEFT", leftAt: now, leftReason: "NOT_RECORDED" },
    });
    await this.db.walkIn.updateMany({
      where: { cameAt: before, OR: [{ name: { not: null } }, { phone: { not: null } }] }, data: { name: null, phone: null },
    });
  }

  // ─── Private ────────────────────────────────────────────────

  private loadWaiting(now: Date) {
    const { start, end } = nairobiDayBounds(nairobiDate(now));
    return this.db.walkIn.findMany({
      where: { status: { in: [...ON_THE_LIST] }, cameAt: { gte: start, lt: end } },
      include: { services: SERVICES }, orderBy: [{ cameAt: "asc" }, { id: "asc" }],
    });
  }

  private async loadSalon(at: Date, withoutBookingId?: string): Promise<Salon> {
    const now = minuteOf(at);
    const date = nairobiDate(at);
    const { start, end } = nairobiDayBounds(date);
    const [rules, days, skills, chairUse, inChair] = await Promise.all([
      loadRules(this.db),
      loadTechnicianDays(this.db, date, [], { excludeBookingId: withoutBookingId }).catch((error: unknown): TechnicianDay[] => {
        if (error instanceof SalonClosedError) return [];
        throw error;
      }),
      this.db.technicianSkill.findMany({ select: { technicianId: true, serviceId: true } }),
      loadChairUse(this.db, start, end, withoutBookingId),
      // Visits whose client we know came, and nobody has marked done yet.
      this.db.calendarEntry.findMany({
        where: {
          isActive: true, startsAt: { gte: start, lte: new Date(now) },
          booking: { status: { in: ["APPROVED", "RESCHEDULED"] }, arrivedAt: { not: null } },
        },
        select: { technicianId: true, startsAt: true, booking: { select: { arrivedAt: true, durationMinutes: true } } },
      }),
    ]);
    const technicians: QueueTechnician[] = days.map((day) => {
      const visits = inChair.filter((e) => e.technicianId === day.id).map(({ startsAt, booking }) => {
        // A client who came late finishes late. One who should be done could finish any moment.
        const began = Math.max(startsAt.getTime(), booking!.arrivedAt!.getTime());
        const done = Math.max(began + booking!.durationMinutes * MINUTE, now + (rules.cleanUpMinutes === 0 ? MINUTE : 0));
        return { start: startsAt.getTime(), end: Math.ceil(done / MINUTE) * MINUTE + rules.cleanUpMinutes * MINUTE };
      });
      return {
        ...day,
        busy: [...day.busy, ...visits],
        serviceIds: skills.filter((s) => s.technicianId === day.id).map((s) => s.serviceId),
      };
    });
    return { now, technicians, cleanUpMinutes: rules.cleanUpMinutes, chairs: rules.pedicureChairs, chairUse };
  }

  private async newPerson(ids: string[]) {
    const serviceIds = [...new Set(ids)];
    const found = await this.db.nailService.findMany({ where: { id: { in: serviceIds } } });
    const { durationMinutes, priceKes } = BookingDomainService.totals(serviceIds, found);
    const person: QueuePerson = {
      id: "new", minutes: durationMinutes, serviceIds, askedForId: null, needsChair: found.some((s) => s.category === "PEDICURE"),
    };
    return { person, serviceIds, minutes: durationMinutes, priceKes };
  }

  /** Who takes them now. Refuses a visit that would delay a booking, or anyone ahead. */
  private decide(
    person: QueuePerson, ahead: QueuePerson[], suggested: Turn | null, choice: WalkInChoice, salon: Salon,
    rows: Array<{ id: string; name: string | null }>,
  ) {
    const technicianId = choice.technicianId ?? suggested?.technicianId;
    const technician = salon.technicians.find((t) => t.id === technicianId);
    if (!technician || !canTake(technician, person) || !fitsAt(technician, person, salon.now, salon)) throw new WalkInCannotStartError();
    const turn = { technicianId: technician.id, start: salon.now };
    const waitsLonger = whoWouldWait(ahead, person, turn, salon);
    if (waitsLonger) throw new WalkInOrderError(rows.find((r) => r.id === waitsLonger)?.name ?? null);
    const isOther = technician.id !== suggested?.technicianId;
    if (isOther && !choice.why) throw new WalkInWhyMissingError();
    return { turn, suggestedId: suggested?.technicianId ?? null, isOther };
  }

  /** The booking, its calendar entry and the queue change: all together, or not at all. */
  private async save(
    turn: Turn, person: QueuePerson, salon: Salon, customerId: string | undefined, actor: WalkInActor,
    record: (tx: DatabaseTransaction, bookingId: string) => Promise<void>,
  ): Promise<string> {
    const start = new Date(turn.start);
    const { technicianId } = turn;
    const found = await this.db.nailService.findMany({ where: { id: { in: person.serviceIds } } });
    const { durationMinutes, priceKes } = BookingDomainService.totals(person.serviceIds, found);
    const services = person.serviceIds.map((id) => found.find((s) => s.id === id)!);
    const time = times(start, durationMinutes, salon.cleanUpMinutes);
    try {
      return await saveWithTechnician(this.db, technicianId, async (tx) => {
        if (person.needsChair && salon.chairs !== null) await assertChairFree(tx, salon.chairs, start, time.busyUntil);
        const booking = await tx.booking.create({
          data: {
            reference: generateReference(),
            customerId: customerId ?? null,
            appointmentAt: start,
            arrivedAt: start,
            durationMinutes,
            priceKes,
            status: "APPROVED",
            source: "WALK_IN",
            services: {
              create: services.map((s, position) => ({
                serviceId: s.id, technicianId, serviceName: s.name, price: s.priceKes, durationMin: s.durationMinutes, position,
              })),
            },
            payments: { create: { amountKes: priceKes } },
            statusHistory: { create: { toStatus: "APPROVED", actorType: actor.type, actorId: actor.id } },
            calendarEntries: { create: { technicianId, kind: "WALK_IN", ...time } },
          },
        });
        await record(tx, booking.id);
        await audit(tx, booking.id, "walk_in.started", { actorType: actor.type, actorId: actor.id }, null, {
          appointmentAt: start.toISOString(), technicianId,
        });
        return booking.id;
      });
    } catch (error) {
      if (isOverlapError(error)) throw new BookingConflictError();
      throw error;
    }
  }
}

const minuteOf = (at: Date): number => Math.floor(at.getTime() / MINUTE) * MINUTE;

/** Now stays now. Anything later is rounded up. */
export const shownStart = (start: number, now: number): Date => new Date(start <= now ? now : roundUpWait(start));

function toPerson(row: { id: string; askedForId: string | null; services: Array<{ service: { id: string; durationMinutes: number; category: string } }> }): QueuePerson {
  return {
    id: row.id,
    askedForId: row.askedForId,
    serviceIds: row.services.map((s) => s.service.id),
    minutes: row.services.reduce((sum, s) => sum + s.service.durationMinutes, 0),
    needsChair: row.services.some((s) => s.service.category === "PEDICURE"),
  };
}

const details = (input: NewWalkIn, serviceIds: string[], actor: WalkInActor) => ({
  name: input.name ?? null,
  phone: input.phone ?? null,
  customerId: input.customerId ?? null,
  addedById: actor.id,
  services: { create: serviceIds.map((serviceId, position) => ({ serviceId, position })) },
});
