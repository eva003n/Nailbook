/**
 * The salon's rules, which the owner can change. The numbers and their sources
 * are in docs/PRODUCT_REQUIREMENTS.md. Defaults are used until a row is saved.
 */
import type { Database } from "../lib/prisma.js";

export interface SalonRules {
  depositsEnabled: boolean;
  depositPercent: number;
  holdMinutes: number;
  freeCancelHours: number;
  /** Website only. Staff can book sooner */
  minimumNoticeMinutes: number;
  /** Website only */
  maxAdvanceDays: number;
  cleanUpMinutes: number;
  /** Null means chairs aren't counted */
  pedicureChairs: number | null;
  autoApprove: boolean;
  leaveDaysPerYear: number;
}

export const DEFAULT_RULES: SalonRules = {
  depositsEnabled: false,
  depositPercent: 50,
  holdMinutes: 15,
  freeCancelHours: 24,
  minimumNoticeMinutes: 120,
  maxAdvanceDays: 30,
  cleanUpMinutes: 15,
  pedicureChairs: null,
  autoApprove: false,
  leaveDaysPerYear: 21,
};

/** The one row in `salon_settings`. */
export const SETTINGS_ID = "salon";

export async function loadRules(db: Pick<Database, "salonSettings">): Promise<SalonRules> {
  const row = await db.salonSettings.findUnique({ where: { id: SETTINGS_ID } });
  if (!row) return DEFAULT_RULES;
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...rules } = row;
  return rules;
}

/** Rounded up to a whole shilling, because M-Pesa doesn't take cents. */
export const depositFor = (priceKes: number, percent: number): number => Math.ceil((priceKes * percent) / 100);

const hours = (n: number) => `${n} ${n === 1 ? "hour" : "hours"}`;

/** What a client agrees to before paying. We keep the exact text they saw. */
export function bookingRules(rules: SalonRules) {
  const { depositPercent, holdMinutes, freeCancelHours } = rules;
  const text = [
    `You pay a ${depositPercent}% deposit by M-Pesa to book. The rest is paid at the salon.`,
    `We hold your time for ${holdMinutes} minutes while you pay. After that, it is free for others.`,
    `You can cancel or reschedule until ${hours(freeCancelHours)} before your visit. If you cancel by then, you get your deposit back.`,
    "If you cancel later or don't come, the salon keeps your deposit.",
    "If the salon cancels, you get your deposit back.",
  ].join("\n");
  const values = { depositPercent, holdMinutes, freeCancelHours };
  return { version: `${depositPercent}-${holdMinutes}-${freeCancelHours}`, text, values };
}
