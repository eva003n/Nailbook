import { formatDateShort, formatTime } from "@/lib/format";
import { minutesOfDay, nairobiDay } from "@/lib/time";
import type { TimeOffType } from "@/lib/schemas";

export const TIME_OFF_NAMES: Record<TimeOffType, string> = { LEAVE: "Leave", SICK: "Sick", OTHER: "Other" };

/** "Fri 22 Jan, all day" or "Mon 1 Feb, 2:00 PM to 7:00 PM" */
export function formatPeriod({ startsAt, endsAt }: { startsAt: string; endsAt: string }): string {
  const last = new Date(Date.parse(endsAt) - 1).toISOString();
  const oneDay = nairobiDay(startsAt) === nairobiDay(last);
  if (minutesOfDay(startsAt) === 0 && minutesOfDay(endsAt) === 0) {
    return oneDay ? `${formatDateShort(startsAt)}, all day` : `${formatDateShort(startsAt)} to ${formatDateShort(last)}`;
  }
  return oneDay
    ? `${formatDateShort(startsAt)}, ${formatTime(startsAt)} to ${formatTime(endsAt)}`
    : `${formatDateShort(startsAt)}, ${formatTime(startsAt)} to ${formatDateShort(endsAt)}, ${formatTime(endsAt)}`;
}
