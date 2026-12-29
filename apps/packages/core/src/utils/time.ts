/**
 * Nairobi time helpers.
 *
 * Everything is stored in UTC. The salon's hours and "today" are Nairobi time,
 * whatever timezone the server runs in. Kenya is always UTC+3, with no
 * daylight saving.
 */
const OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" of this instant in Nairobi. */
export function nairobiDate(at: Date = new Date()): string {
  return new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** "HH:mm" (24-hour) of this instant in Nairobi. */
export function nairobiTime(at: Date): string {
  return new Date(at.getTime() + OFFSET_MS).toISOString().slice(11, 16);
}

/** 0 = Sunday … 6 = Saturday, in Nairobi. */
export function nairobiWeekday(at: Date): number {
  return new Date(at.getTime() + OFFSET_MS).getUTCDay();
}

/** The instant when the clock in Nairobi shows `time` ("HH:mm") on `date` ("YYYY-MM-DD"). */
export function fromNairobi(date: string, time = "00:00"): Date {
  return new Date(`${date}T${time}:00.000+03:00`);
}

/** Start (inclusive) and end (exclusive) of a Nairobi day. */
export function nairobiDayBounds(date: string = nairobiDate()): { start: Date; end: Date } {
  const start = fromNairobi(date);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** Add whole days to a "YYYY-MM-DD" date. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** "Thu 14 Jan, 2:00 PM" in Nairobi, as shown to clients. */
export function formatNairobi(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
    timeZone: "Africa/Nairobi",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}, ${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()}`;
}
