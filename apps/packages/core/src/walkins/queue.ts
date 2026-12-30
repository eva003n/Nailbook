/**
 * Who can take each waiting walk-in, and when. No database access.
 *
 * People are placed in the order they came. Each one's time is set aside
 * before the next is placed, so a shorter visit can use a gap, but never makes
 * anyone ahead wait longer. Nothing here holds time in the calendar: that
 * happens only when a visit starts.
 */
import { hasFreeChair, isFree, type Period, type TechnicianDay } from "../services/availability.js";

const MINUTE = 60_000;
/** Waits are rounded up to this, because one that is too short loses trust. */
export const WAIT_STEP_MINUTES = 5;

export interface QueueTechnician extends TechnicianDay {
  serviceIds: string[];
}

export interface QueuePerson {
  id: string;
  minutes: number;
  serviceIds: string[];
  needsChair: boolean;
  /** The only technician they'll wait for */
  askedForId: string | null;
}

export interface Salon {
  now: number;
  technicians: QueueTechnician[];
  cleanUpMinutes: number;
  /** Null means chairs aren't counted */
  chairs: number | null;
  chairUse: Period[];
}

export interface Turn {
  technicianId: string;
  start: number;
}

export const roundUpWait = (at: number): number => Math.ceil(at / (WAIT_STEP_MINUTES * MINUTE)) * WAIT_STEP_MINUTES * MINUTE;

const periodOf = (start: number, person: QueuePerson, salon: Salon): Period => ({
  start, end: start + (person.minutes + salon.cleanUpMinutes) * MINUTE,
});

export function canTake(technician: QueueTechnician, person: QueuePerson): boolean {
  return person.serviceIds.every((id) => technician.serviceIds.includes(id));
}

/** Does the whole visit and its clean-up fit from this moment? */
export function fitsAt(technician: QueueTechnician, person: QueuePerson, start: number, salon: Salon): boolean {
  return (
    // Clean-up must also end by closing time, as for a website booking.
    isFree(technician, start, person.minutes, { cleanUpMinutes: salon.cleanUpMinutes, online: true }) &&
    (!person.needsChair || salon.chairs === null || hasFreeChair(salon.chairUse, salon.chairs, periodOf(start, person, salon)))
  );
}

/** The first moment from now that this technician can take them today, or null. */
export function earliestStart(technician: QueueTechnician, person: QueuePerson, salon: Salon): number | null {
  if (!canTake(technician, person)) return null;
  const from = Math.max(salon.now, technician.opens);
  // A visit can only become possible now, or when something else ends.
  const moments = [from, ...technician.busy.map((b) => b.end), ...(person.needsChair ? salon.chairUse.map((u) => u.end) : [])];
  const fitting = moments.filter((at) => at >= from && fitsAt(technician, person, at, salon));
  return fitting.length > 0 ? Math.min(...fitting) : null;
}

/** Soonest first. If two people can start together, the one with the lightest day. */
export function bestTurn(person: QueuePerson, salon: Salon): Turn | null {
  let best: (Turn & { load: number }) | null = null;
  for (const technician of salon.technicians) {
    if (person.askedForId && person.askedForId !== technician.id) continue;
    const start = earliestStart(technician, person, salon);
    if (start === null) continue;
    if (!best || start < best.start || (start === best.start && technician.load < best.load)) {
      best = { technicianId: technician.id, start, load: technician.load };
    }
  }
  return best && { technicianId: best.technicianId, start: best.start };
}

/** The salon as it would be with this visit in it. */
export function withVisit(salon: Salon, person: QueuePerson, turn: Turn): Salon {
  const period = periodOf(turn.start, person, salon);
  return {
    ...salon,
    technicians: salon.technicians.map((t) =>
      t.id === turn.technicianId ? { ...t, busy: [...t.busy, period], load: t.load + person.minutes } : t),
    chairUse: person.needsChair ? [...salon.chairUse, period] : salon.chairUse,
  };
}

/** Everyone's turn, in the order they came, and the salon once they are all placed. Null means no time left today. */
export function planQueue(people: QueuePerson[], salon: Salon): { turns: Map<string, Turn | null>; after: Salon } {
  const turns = new Map<string, Turn | null>();
  let after = salon;
  for (const person of people) {
    const turn = bestTurn(person, after);
    turns.set(person.id, turn);
    if (turn) after = withVisit(after, person, turn);
  }
  return { turns, after };
}

/** The first person ahead who would wait longer if this visit started, or null when nobody would. */
export function whoWouldWait(ahead: QueuePerson[], person: QueuePerson, turn: Turn, salon: Salon): string | null {
  const before = planQueue(ahead, salon).turns;
  const after = planQueue(ahead, withVisit(salon, person, turn)).turns;
  for (const { id } of ahead) {
    const was = before.get(id);
    const is = after.get(id);
    if (was && (!is || is.start > was.start)) return id;
  }
  return null;
}

/** The next time this technician has nothing on, and what ends it. */
export function nextGap(technician: TechnicianDay, now: number): { from: number; until: number; closes: boolean } | null {
  let from = Math.max(now, technician.opens);
  for (const b of [...technician.busy].sort((a, z) => a.start - z.start)) {
    if (b.end <= from) continue;
    if (b.start > from) return { from, until: Math.min(b.start, technician.closes), closes: b.start >= technician.closes };
    from = b.end;
  }
  return from < technician.closes ? { from, until: technician.closes, closes: true } : null;
}
