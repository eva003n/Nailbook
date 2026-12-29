/**
 * Counts days off. Nailbook only counts: it doesn't decide what someone is owed.
 * Rules and sources: docs/PRODUCT_REQUIREMENTS.md, "Calendar".
 */
import { addDays, fromNairobi, nairobiDate } from "@nailbook/core";

export interface NormalDay { dayOfWeek: number; startTime: string; endTime: string; isWorking: boolean }
interface Period { startsAt: Date; endsAt: Date }

const weekday = (date: string) => new Date(`${date}T00:00:00.000Z`).getUTCDay();

/** Working days inside the periods, in halves. Days they wouldn't have worked don't count. */
export function countDaysOff(periods: Period[], year: number, week: NormalDay[]): number {
  const minutesOff = new Map<string, number>();
  for (const { startsAt, endsAt } of periods) {
    const last = nairobiDate(new Date(endsAt.getTime() - 1));
    for (let date = nairobiDate(startsAt); date <= last; date = addDays(date, 1)) {
      const day = week.find((d) => d.dayOfWeek === weekday(date));
      if (!date.startsWith(`${year}-`) || !day?.isWorking) continue;
      const from = Math.max(startsAt.getTime(), fromNairobi(date, day.startTime).getTime());
      const to = Math.min(endsAt.getTime(), fromNairobi(date, day.endTime).getTime());
      if (to > from) minutesOff.set(date, (minutesOff.get(date) ?? 0) + (to - from) / 60_000);
    }
  }
  let days = 0;
  for (const [date, minutes] of minutesOff) {
    const { startTime, endTime } = week.find((d) => d.dayOfWeek === weekday(date))!;
    const workingMinutes = (fromNairobi(date, endTime).getTime() - fromNairobi(date, startTime).getTime()) / 60_000;
    days += minutes > workingMinutes / 2 ? 1 : 0.5;
  }
  return days;
}

/** The Mondays of weeks in which someone works all seven days. */
export function weeksWithoutRest(input: {
  from: string;
  weeks: number;
  week: NormalDay[];
  changes: Array<{ date: string; isWorking: boolean }>;
  timeOff: Period[];
}): string[] {
  const monday = addDays(input.from, -((weekday(input.from) + 6) % 7));
  const works = (date: string) => {
    const normal = input.week.find((d) => d.dayOfWeek === weekday(date));
    const changed = input.changes.find((c) => c.date === date);
    if (!(changed ?? normal)?.isWorking) return false;
    if (!normal) return true;
    const opens = fromNairobi(date, normal.startTime);
    const closes = fromNairobi(date, normal.endTime);
    return !input.timeOff.some((t) => t.startsAt <= opens && t.endsAt >= closes);
  };
  return Array.from({ length: input.weeks }, (_, i) => addDays(monday, i * 7)).filter((start) =>
    Array.from({ length: 7 }, (_, d) => addDays(start, d)).every(works));
}
