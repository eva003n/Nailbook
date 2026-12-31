/** Reading a technician's day: what is happening now, and what blocks their time. */
import type { BookingStatus, CalendarDay, CalendarEntry, CalendarTechnician } from "@/lib/schemas";
import { clockMinutes, minutesOfDay, nairobiDay } from "@/lib/time";
import { formatClock } from "@/lib/format";
import { isConfirmed, isOpen } from "@/lib/status";

export type BookedEntry = CalendarEntry & { booking: NonNullable<CalendarEntry["booking"]> };

export function bookedEntries(technician: CalendarTechnician): BookedEntry[] {
  return technician.entries.filter((e): e is BookedEntry => e.booking !== null);
}

function covers(entry: { startsAt: string; endsAt: string }, now: Date): boolean {
  return Date.parse(entry.startsAt) <= now.getTime() && now.getTime() < Date.parse(entry.endsAt);
}

/** After this, staff are reminded to call (FR-WK-14). */
const GRACE_MINUTES = 15;
/** After this, staff may mark a no-show. */
export const NO_SHOW_MINUTES = 30;

/** Clients come a little early, so staff can note it from this long before the visit. */
const EARLY_MINUTES = 30;

interface Visit {
  status: BookingStatus;
  arrivedAt: string | null;
  limited: boolean;
  startsAt: string;
}

/** Whether to ask staff to tap "They're here": from shortly before the visit, on the same day, until it is noted. */
export function isExpected({ status, arrivedAt, limited, startsAt }: Visit, now: Date): boolean {
  return (
    isConfirmed(status) && !arrivedAt && !limited &&
    now.getTime() >= Date.parse(startsAt) - EARLY_MINUTES * 60_000 && nairobiDay(startsAt) === nairobiDay(now)
  );
}

/** How late a booked client is, once the grace period is over. Null when they are here, on time, or no longer expected. */
export function minutesLate({ booking, startsAt, endsAt }: BookedEntry, now: Date): number | null {
  if (!isConfirmed(booking.status) || booking.arrivedAt || !covers({ startsAt, endsAt }, now)) return null;
  const minutes = Math.floor((now.getTime() - Date.parse(startsAt)) / 60_000);
  return minutes >= GRACE_MINUTES ? minutes : null;
}

export interface LateClient {
  entry: BookedEntry;
  technician: CalendarTechnician;
  minutes: number;
}

/** Booked clients staff should call, the latest first. */
export function lateClients(day: CalendarDay, now: Date): LateClient[] {
  return day.technicians
    .flatMap((technician) =>
      bookedEntries(technician).flatMap((entry) => {
        const minutes = minutesLate(entry, now);
        return minutes === null ? [] : [{ entry, technician, minutes }];
      }),
    )
    .sort((a, b) => b.minutes - a.minutes);
}

/** The confirmed booking happening right now. A late client isn't in the chair yet. */
export function inChair(technician: CalendarTechnician, now: Date): BookedEntry | undefined {
  return bookedEntries(technician).find((e) => isConfirmed(e.booking.status) && covers(e, now) && minutesLate(e, now) === null);
}

function isAtWork({ hours, entries }: CalendarTechnician, now: Date): boolean {
  if (!hours) return false;
  const minute = minutesOfDay(now);
  if (minute < clockMinutes(hours.startTime) || minute >= clockMinutes(hours.endTime)) return false;
  if (hours.breakStart && hours.breakEnd && minute >= clockMinutes(hours.breakStart) && minute < clockMinutes(hours.breakEnd)) return false;
  return !entries.some((e) => e.kind === "TIME_OFF" && covers(e, now));
}

/** Technicians at work now, and how many of them have nobody in the chair. */
export function chairsNow(day: CalendarDay, now: Date): { free: number; total: number } {
  const working = day.technicians.filter((t) => isAtWork(t, now));
  const busy = working.filter((t) => t.entries.some((e) => e.kind !== "TIME_OFF" && covers({ ...e, endsAt: e.busyUntil }, now)));
  return { free: working.length - busy.length, total: working.length };
}

/** Bookings still to start today, soonest first. Late clients are still expected. */
export function nextToday(day: CalendarDay, now: Date) {
  return day.technicians
    .flatMap((technician) => bookedEntries(technician).map((entry) => ({ entry, technician })))
    .filter(({ entry }) => isOpen(entry.booking.status) && (Date.parse(entry.startsAt) > now.getTime() || minutesLate(entry, now) !== null))
    .sort((a, b) => a.entry.startsAt.localeCompare(b.entry.startsAt));
}

export interface DayBlock {
  key: string;
  label: string;
  /** Minutes since midnight */
  from: number;
  to: number;
}

/** Time nobody can be booked: outside working hours, breaks and time off. */
export function closedBlocks(technician: CalendarTechnician, date: string, from: number, to: number): DayBlock[] {
  const { hours, entries } = technician;
  const blocks: DayBlock[] = [];
  if (!hours) {
    blocks.push({ key: "off", label: "Not working", from, to });
  } else {
    const start = clockMinutes(hours.startTime);
    const end = clockMinutes(hours.endTime);
    if (start > from) blocks.push({ key: "before", label: `Starts at ${formatClock(hours.startTime)}`, from, to: start });
    if (hours.breakStart && hours.breakEnd) {
      blocks.push({ key: "break", label: "Lunch", from: clockMinutes(hours.breakStart), to: clockMinutes(hours.breakEnd) });
    }
    if (end < to) blocks.push({ key: "after", label: `Finishes at ${formatClock(hours.endTime)}`, from: end, to });
  }
  for (const e of entries) {
    if (e.kind !== "TIME_OFF") continue;
    blocks.push({ key: e.id, label: e.note || "Time off", ...clamp(e.startsAt, e.endsAt, date, from, to) });
  }
  return blocks.filter((b) => b.to > b.from);
}

/** Part of a time range that falls on this day, between two minutes. */
export function clamp(startsAt: string, endsAt: string, date: string, from: number, to: number) {
  const start = nairobiDay(startsAt) < date ? from : minutesOfDay(startsAt);
  const end = nairobiDay(endsAt) > date ? to : minutesOfDay(endsAt);
  return { from: Math.max(from, start), to: Math.min(to, end) };
}

/** Whole hours that fit the salon's day and everything booked in it. */
export function dayRange(day: CalendarDay): { from: number; to: number } {
  const starts: number[] = [];
  const ends: number[] = [];
  if (day.salon.isOpen && day.salon.openTime && day.salon.closeTime) {
    starts.push(clockMinutes(day.salon.openTime));
    ends.push(clockMinutes(day.salon.closeTime));
  }
  for (const t of day.technicians) {
    if (t.hours && day.salon.isOpen) {
      starts.push(clockMinutes(t.hours.startTime));
      ends.push(clockMinutes(t.hours.endTime));
    }
    for (const e of bookedEntries(t)) {
      starts.push(minutesOfDay(e.startsAt));
      ends.push(nairobiDay(e.endsAt) > day.date ? 1440 : minutesOfDay(e.endsAt));
    }
  }
  if (starts.length === 0) return { from: 8 * 60, to: 18 * 60 };
  return { from: Math.floor(Math.min(...starts) / 60) * 60, to: Math.min(1440, Math.ceil(Math.max(...ends) / 60) * 60) };
}
