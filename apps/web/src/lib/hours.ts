import { formatClock } from "@/lib/format";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** The week starts on Monday; 0 is Sunday in the API. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

export function dayName(dayOfWeek: number): string {
  return DAYS[dayOfWeek] ?? "";
}

export interface DayHours {
  dayOfWeek: number;
  start: string;
  end: string;
  open: boolean;
}

/** Joins days with the same hours: "Monday to Saturday", "7:00 AM to 7:00 PM". */
export function hoursSummary(days: DayHours[], closedWord: string): { days: string; hours: string }[] {
  const groups: { first: number; last: number; hours: string }[] = [];
  for (const dayOfWeek of WEEK) {
    const day = days.find((d) => d.dayOfWeek === dayOfWeek);
    const hours = day?.open ? `${formatClock(day.start)} to ${formatClock(day.end)}` : closedWord;
    const previous = groups.at(-1);
    if (previous?.hours === hours) previous.last = dayOfWeek;
    else groups.push({ first: dayOfWeek, last: dayOfWeek, hours });
  }
  return groups.map(({ first, last, hours }) => ({ days: first === last ? dayName(first) : `${dayName(first)} to ${dayName(last)}`, hours }));
}

/** What is wrong with a week of hours, in words, or null. */
export function hoursProblem(days: DayHours[]): string | null {
  const wrong = days.find((d) => d.open && (!d.start || !d.end || d.end <= d.start));
  return wrong ? `${dayName(wrong.dayOfWeek)} must end after it starts.` : null;
}
