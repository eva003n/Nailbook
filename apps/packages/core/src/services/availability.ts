/**
 * Who is free, and when.
 *
 * This only decides which times to offer and which technicians to try. It can
 * be out of date by the time a booking is saved. The guarantee against double
 * booking is the exclusion constraint on `calendar_entries` in the database.
 */
import type { Database } from "../lib/prisma.js";
import { fromNairobi, nairobiDate, nairobiDayBounds } from "../utils/time.js";
import { loadRules, type SalonRules } from "./settings.js";

/** Fixed. Everything the owner can change is in `settings.ts`. */
export const BOOKING_CONFIG = {
  slotIntervalMinutes: 15,
};

const MINUTE = 60_000;

export type AvailabilityDb = Pick<
  Database,
  "businessHours" | "nailService" | "technician" | "calendarEntry" | "salonSettings"
>;

export class SalonClosedError extends Error {
  constructor() {
    super("The salon is closed on the requested date");
    this.name = "SalonClosedError";
  }
}

export interface Period {
  start: number;
  end: number;
}

/** How a visit is booked, which decides how strict the rules are. */
export interface VisitRules {
  cleanUpMinutes: number;
  /** Booked by a client: clean-up must also end by closing time */
  online: boolean;
}

export interface TechnicianDay {
  id: string;
  name: string;
  opens: number;
  closes: number;
  busy: Period[];
  /** Minutes already booked that day; used to pick the lightest day. */
  load: number;
}

export interface AvailabilityOptions {
  technicianId?: string | undefined;
  /** Ignore this booking's own time, when rescheduling it. */
  excludeBookingId?: string | undefined;
  /** True when a client books, false for staff */
  online?: boolean | undefined;
}

/** Technicians who work that day and can do every service, lightest day first. */
export async function loadTechnicianDays(
  db: AvailabilityDb,
  date: string,
  serviceIds: string[],
  options: AvailabilityOptions = {},
): Promise<TechnicianDay[]> {
  const dayOfWeek = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const { start, end } = nairobiDayBounds(date);

  const salon = await db.businessHours.findUnique({ where: { dayOfWeek } });
  if (!salon || !salon.isActive) throw new SalonClosedError();

  const technicians = await db.technician.findMany({
    where: {
      isActive: true,
      ...(options.technicianId ? { id: options.technicianId } : {}),
      AND: serviceIds.map((serviceId) => ({ skills: { some: { serviceId } } })),
    },
    include: {
      workingHours: { where: { dayOfWeek } },
      dayChanges: { where: { date } },
      calendarEntries: {
        where: {
          isActive: true,
          startsAt: { lt: end },
          busyUntil: { gt: start },
          ...(options.excludeBookingId
            ? { OR: [{ bookingId: null }, { bookingId: { not: options.excludeBookingId } }] }
            : {}),
        },
      },
    },
    orderBy: { sortOrder: "asc" },
  });

  return technicians
    .flatMap((t) => {
      // A changed day wins over the normal week.
      const hours = t.dayChanges[0] ?? t.workingHours[0];
      if (!hours?.isWorking) return [];
      const busy = t.calendarEntries.map((e) => ({ start: e.startsAt.getTime(), end: e.busyUntil.getTime() }));
      if (hours.breakStart && hours.breakEnd) {
        busy.push({
          start: fromNairobi(date, hours.breakStart).getTime(),
          end: fromNairobi(date, hours.breakEnd).getTime(),
        });
      }
      return [{
        id: t.id,
        name: t.name,
        opens: Math.max(fromNairobi(date, salon.openTime).getTime(), fromNairobi(date, hours.startTime).getTime()),
        closes: Math.min(fromNairobi(date, salon.closeTime).getTime(), fromNairobi(date, hours.endTime).getTime()),
        busy,
        load: t.calendarEntries
          .filter((e) => e.kind === "BOOKING" || e.kind === "WALK_IN")
          .reduce((sum, e) => sum + (e.endsAt.getTime() - e.startsAt.getTime()) / MINUTE, 0),
      }];
    })
    .sort((a, b) => a.load - b.load);
}

/** Can this technician start a visit at `start` lasting `minutes`, including clean-up? */
export function isFree(day: TechnicianDay, start: number, minutes: number, { cleanUpMinutes, online }: VisitRules): boolean {
  const end = start + minutes * MINUTE;
  const busyUntil = end + cleanUpMinutes * MINUTE;
  return (
    start >= day.opens &&
    (online ? busyUntil : end) <= day.closes &&
    !day.busy.some((b) => start < b.end && busyUntil > b.start)
  );
}

/**
 * Does this visit sit right next to something else: another booking, a break,
 * or the start or end of the day? Those times leave no gap too short to use.
 */
export function fitsSnugly(day: TechnicianDay, start: number, minutes: number, { cleanUpMinutes, online }: VisitRules): boolean {
  const end = start + minutes * MINUTE;
  const busyUntil = end + cleanUpMinutes * MINUTE;
  const step = BOOKING_CONFIG.slotIntervalMinutes * MINUTE;
  const previous = Math.max(day.opens, ...day.busy.filter((b) => b.end <= start).map((b) => b.end));
  const next = Math.min(...day.busy.filter((b) => b.start >= busyUntil).map((b) => b.start));
  const untilNext = next === Infinity ? day.closes - (online ? busyUntil : end) : next - busyUntil;
  return start - previous < step || untilNext < step;
}

// ─── Pedicure chairs ─────────────────────────────────────────

/** Visits that need a pedicure chair and overlap a period. */
export async function loadChairUse(
  db: Pick<Database, "calendarEntry">, from: Date, to: Date, excludeBookingId?: string,
): Promise<Period[]> {
  const entries = await db.calendarEntry.findMany({
    where: {
      isActive: true, startsAt: { lt: to }, busyUntil: { gt: from },
      booking: {
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        services: { some: { service: { category: "PEDICURE" } } },
      },
    },
    select: { startsAt: true, busyUntil: true },
  });
  return entries.map((e) => ({ start: e.startsAt.getTime(), end: e.busyUntil.getTime() }));
}

/** Is a chair free for the whole period? Counts how many are in use at the busiest moment. */
export function hasFreeChair(inUse: Period[], chairs: number, period: Period): boolean {
  const during = inUse.filter((u) => u.start < period.end && u.end > period.start);
  // The busiest moment is always when one of the visits starts.
  const moments = [period.start, ...during.map((u) => u.start).filter((s) => s > period.start)];
  return moments.every((at) => during.filter((u) => u.start <= at && u.end > at).length < chairs);
}

/** Technicians free for one exact time, lightest day first. */
export async function findFreeTechnicians(
  db: AvailabilityDb,
  start: Date,
  minutes: number,
  serviceIds: string[],
  options: AvailabilityOptions & { rules?: SalonRules } = {},
): Promise<TechnicianDay[]> {
  const { cleanUpMinutes } = options.rules ?? (await loadRules(db));
  const days = await loadTechnicianDays(db, nairobiDate(start), serviceIds, options);
  return days.filter((day) => isFree(day, start.getTime(), minutes, { cleanUpMinutes, online: options.online ?? false }));
}
