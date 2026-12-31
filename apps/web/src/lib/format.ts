import { addDays, nairobiDay, nairobiTime } from "@/lib/time";

const ZONE = "Africa/Nairobi";

function inZone(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, ...options }).format(new Date(iso)).replace(",", "");
}

/** "KSh 1,500" */
export function formatKes(amount: number): string {
  return `KSh\u00A0${amount.toLocaleString("en-KE")}`;
}

/** "2:00 PM" */
export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hour12: true })
    .format(new Date(iso))
    .replace("\u202F", " ");
}

/** "14:00" to "2:00 PM" */
export function formatClock(clock: string): string {
  return formatTime(nairobiTime("2026-01-01", clock));
}

/** "Thursday 5 June" */
export function formatDate(iso: string): string {
  return inZone(iso, { weekday: "long", day: "numeric", month: "long" });
}

/** "Thu 5 Jun" */
export function formatDateShort(iso: string): string {
  return inZone(iso, { weekday: "short", day: "numeric", month: "short" });
}

/** "5 Jun 2026" */
export function formatDateYear(iso: string): string {
  return inZone(iso, { day: "numeric", month: "short", year: "numeric" });
}

/** "March 2026" */
export function formatMonth(iso: string): string {
  return inZone(iso, { month: "long", year: "numeric" });
}

export function isToday(iso: string): boolean {
  return nairobiDay(iso) === nairobiDay();
}

/** "Today", "Tomorrow", "Yesterday" or "Thu 5 Jun" */
export function formatDayName(iso: string): string {
  const day = nairobiDay(iso);
  const today = nairobiDay();
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  if (day === addDays(today, -1)) return "Yesterday";
  return formatDateShort(iso);
}

/** "Today, 2:00 PM" */
export function formatWhen(iso: string): string {
  return `${formatDayName(iso)}, ${formatTime(iso)}`;
}

/** "45 min", "2 hours", "1 hr 30 min" */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return hours === 1 ? "1 hour" : `${hours} hours`;
  return `${hours} hr ${rest} min`;
}

export function endOf(startIso: string, minutes: number): string {
  return new Date(Date.parse(startIso) + minutes * 60_000).toISOString();
}

/** Any Kenyan mobile format to "+254 712 345 678", with spaces that never break across lines (falls back to the input). */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("254") ? digits.slice(3) : digits.startsWith("0") ? digits.slice(1) : digits;
  if (local.length !== 9) return phone;
  return ["+254", local.slice(0, 3), local.slice(3, 6), local.slice(6)].join("\u00a0");
}

/** Something a phone's dialler accepts. */
export function phoneHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `tel:+${digits.replace(/^0/, "254")}`;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${plural(hours, "hour")} ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${plural(days, "day")} ago`;
  return formatDateYear(iso);
}
