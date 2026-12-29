import {
  BOOKING_CONFIG,
  fitsSnugly,
  hasFreeChair,
  isFree,
  loadChairUse,
  loadTechnicianDays,
  type AvailabilityDb,
  type AvailabilityOptions,
} from "./availability.js";
import { loadRules } from "./settings.js";
import { fromNairobi, nairobiDayBounds, nairobiTime } from "../utils/time.js";

const MINUTE = 60_000;

export interface Slot {
  /** "HH:mm" in Nairobi */
  time: string;
  available: boolean;
  /** Fits next to another booking, a break, or the start or end of the day. Show these first */
  suggested: boolean;
  appointmentAt: string;
  /** Technicians who are free at this time */
  technicianIds: string[];
}

export interface DayAvailability {
  date: string;
  durationMinutes: number;
  totalSlots: number;
  availableSlots: number;
  slots: Slot[];
}

/**
 * Start times on a Nairobi date that fit the chosen services.
 * @throws SalonClosedError when the salon doesn't open that day
 */
export async function getAvailableSlots(
  db: AvailabilityDb,
  date: string,
  serviceIds: string,
  options: AvailabilityOptions & { durationMinutes?: number } = {},
): Promise<DayAvailability> {
  const ids = [...new Set(serviceIds.split(",").map((id) => id.trim()).filter(Boolean))];
  const services = await db.nailService.findMany({ where: { id: { in: ids } } });
  if (ids.length === 0 || services.length !== ids.length) throw new Error("Service not found");

  const minutes = options.durationMinutes ?? services.reduce((sum, s) => sum + s.durationMinutes, 0);
  const online = options.online ?? false;
  const [rules, days] = await Promise.all([loadRules(db), loadTechnicianDays(db, date, ids, options)]);
  const visit = { cleanUpMinutes: rules.cleanUpMinutes, online };

  const chairs = services.some((s) => s.category === "PEDICURE") ? rules.pedicureChairs : null;
  const bounds = nairobiDayBounds(date);
  const chairUse = chairs === null ? [] : await loadChairUse(db, bounds.start, bounds.end, options.excludeBookingId);
  const chairFree = (start: number) =>
    chairs === null || hasFreeChair(chairUse, chairs, { start, end: start + (minutes + rules.cleanUpMinutes) * MINUTE });

  const interval = BOOKING_CONFIG.slotIntervalMinutes * MINUTE;
  const dayStart = fromNairobi(date).getTime();
  const opens = Math.min(...days.map((d) => d.opens));
  const closes = Math.max(...days.map((d) => d.closes));
  const earliest = Math.max(opens, Date.now() + (online ? rules.minimumNoticeMinutes * MINUTE : 0));

  const slots: Slot[] = [];
  if (days.length > 0) {
    let start = dayStart + Math.ceil((earliest - dayStart) / interval) * interval;
    for (; start + minutes * MINUTE <= closes; start += interval) {
      const free = chairFree(start) ? days.filter((d) => isFree(d, start, minutes, visit)) : [];
      slots.push({
        time: nairobiTime(new Date(start)),
        available: free.length > 0,
        suggested: free.some((d) => fitsSnugly(d, start, minutes, visit)),
        appointmentAt: new Date(start).toISOString(),
        technicianIds: free.map((d) => d.id),
      });
    }
  }

  return {
    date,
    durationMinutes: minutes,
    totalSlots: slots.length,
    availableSlots: slots.filter((s) => s.available).length,
    slots,
  };
}
