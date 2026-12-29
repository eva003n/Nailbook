/**
 * Dates in the salon's time zone. Kenya is always UTC+3 and has no daylight
 * saving. Never use the device's own time zone: staff and clients may travel.
 * A "day" is a plain YYYY-MM-DD string.
 */
const OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function inNairobi(at: string | Date): Date {
  return new Date(new Date(at).getTime() + OFFSET_MS);
}

export function nairobiDay(at: string | Date = new Date()): string {
  return inNairobi(at).toISOString().slice(0, 10);
}

export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

/** 0 is Sunday, as in the API. */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/** Minutes since midnight in Nairobi. */
export function minutesOfDay(at: string | Date): number {
  const d = inNairobi(at);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** "14:30" on a Nairobi day, as an ISO time. */
export function nairobiTime(day: string, clock = "00:00"): string {
  return new Date(Date.parse(`${day}T${clock}:00Z`) - OFFSET_MS).toISOString();
}

/** "14:30" to 870 */
export function clockMinutes(clock: string): number {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return h * 60 + m;
}
