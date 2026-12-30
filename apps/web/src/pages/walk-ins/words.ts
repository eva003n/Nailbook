/** Sentences about waiting, shared by the walk-in screens. */
import { formatDuration, formatTime, plural } from "@/lib/format";
import type { WaitingPerson, WalkInOptions, WalkInTechnician } from "@/lib/schemas";

const minutesUntil = (at: string, now: Date) => Math.max(0, Math.round((Date.parse(at) - now.getTime()) / 60_000));

/** "in 1 hour", or nothing when it is due now */
export function inHowLong(at: string, now: Date): string {
  // The API already rounds the time up to 5 minutes. Rounding again keeps the two in step.
  const minutes = Math.ceil(minutesUntil(at, now) / 5) * 5;
  return minutes === 0 ? "" : `in ${formatDuration(minutes)}`;
}

function untilWords(until: { at: string; closes: boolean } | null): string {
  if (!until) return "";
  return until.closes ? " until closing" : ` until a ${formatTime(until.at)} booking`;
}

/** Why a technician can or can't take this visit. */
export function freeWords(t: WalkInTechnician, now: Date): string {
  if (t.canStartNow) return t.until && !t.until.closes ? `Free until ${formatTime(t.until.at)}` : "Free until closing";
  const isFreeNow = t.gap !== null && Date.parse(t.gap.from) <= now.getTime();
  if (t.gap && t.ahead) {
    const free = isFreeNow ? "Free now" : `Free at ${formatTime(t.gap.from)}`;
    return `${free}, but ${t.ahead.name ?? "someone"} is next.${t.start ? ` Then from ${formatTime(t.start)}` : ""}`;
  }
  if (t.start) return `Free from ${formatTime(t.start)}${untilWords(t.until)}`;
  const short = t.gap ? `Free ${isFreeNow ? "now" : formatTime(t.gap.from)} to ${formatTime(t.gap.until)}, too short. ` : "No free time left. ";
  return `${short}Finishes at ${formatTime(t.closes)}`;
}

export interface Answer {
  tone: "good" | "wait" | "none";
  lead: string;
  rest: string;
}

/** The answer to give the person at the desk. */
export function answerFor(options: WalkInOptions, chosen: WalkInTechnician | undefined, waiting: WaitingPerson[], name: string, now: Date): Answer {
  if (!options.isOpen) return { tone: "none", lead: "Nobody is working now.", rest: "You can book another day." };
  if (options.technicians.length === 0) return { tone: "none", lead: "Nobody at work today does all of these services.", rest: "Take one off, or book another day." };
  if (!chosen?.start) return { tone: "none", lead: "There is no time left today.", rest: "You can book another day." };
  if (chosen.canStartNow) {
    const done = formatTime(new Date(now.getTime() + options.minutes * 60_000).toISOString());
    const ready = chosen.until && !chosen.until.closes ? `, and ready for the ${formatTime(chosen.until.at)} booking` : "";
    return { tone: "good", lead: `${chosen.name} can start now.`, rest: `Done by ${done}${ready}.${options.waiting > 0 ? " Nobody ahead waits longer." : ""}` };
  }
  const [first] = waiting;
  const ahead = options.waiting === 0 ? "" : options.waiting === 1 && first?.name ? ` ${first.name} is ahead.` : ` ${plural(options.waiting, "person is", "people are")} ahead.`;
  const someoneIsFree = options.technicians.some((t) => t.canStartNow);
  return {
    tone: "wait",
    lead: someoneIsFree ? `${chosen.name} isn't free right now.` : "Nobody is free right now.",
    rest: `${chosen.name} can start ${name || "them"} at ${formatTime(chosen.start)}, ${inHowLong(chosen.start, now) ? `${inHowLong(chosen.start, now).replace("in ", "in about ")}` : "shortly"}.${ahead}`,
  };
}

/** "about 1:00 PM with Njeri" */
export function turnWords(person: WaitingPerson): string {
  return person.turn ? `about ${formatTime(person.turn.start)} with ${person.turn.technicianName}` : "no time left today";
}
