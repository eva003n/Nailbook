/** Paid bookings that nobody has approved. */
import type { Database } from "../../lib/prisma.js";
import { addDays, fromNairobi, nairobiDate } from "../../utils/time.js";

const MINUTE = 60_000;
/** Opening time a paid booking may wait before staff are alerted again. */
export const APPROVAL_WAIT_MINUTES = 120;

interface OpeningDay { dayOfWeek: number; openTime: string; closeTime: string; isActive: boolean }

/** Minutes the salon was open between two moments, so a night doesn't count as waiting. */
export function openMinutesBetween(from: Date, to: Date, week: OpeningDay[]): number {
  let total = 0;
  for (let date = nairobiDate(from); date <= nairobiDate(to); date = addDays(date, 1)) {
    const day = week.find((d) => d.dayOfWeek === new Date(`${date}T00:00:00.000Z`).getUTCDay());
    if (!day?.isActive) continue;
    const opens = Math.max(from.getTime(), fromNairobi(date, day.openTime).getTime());
    const closes = Math.min(to.getTime(), fromNairobi(date, day.closeTime).getTime());
    total += Math.max(0, closes - opens) / MINUTE;
  }
  return total;
}

/** Marks the bookings that have waited too long and returns them. Each is returned once only. */
export async function claimLateApprovals(db: Database, now = new Date()): Promise<string[]> {
  const [week, waiting] = await Promise.all([
    db.businessHours.findMany(),
    db.booking.findMany({
      where: {
        status: "PENDING", deletedAt: null, approvalAlertedAt: null, appointmentAt: { gt: now },
        payments: { some: { kind: "DEPOSIT", status: "SUCCESS" } },
      },
      select: { id: true, payments: { where: { kind: "DEPOSIT" }, select: { completedAt: true } } },
    }),
  ]);
  const claimed: string[] = [];
  for (const { id, payments } of waiting) {
    const paidAt = payments[0]?.completedAt;
    if (!paidAt || openMinutesBetween(paidAt, now, week) < APPROVAL_WAIT_MINUTES) continue;
    const { count } = await db.booking.updateMany({
      where: { id, status: "PENDING", approvalAlertedAt: null }, data: { approvalAlertedAt: now },
    });
    if (count > 0) claimed.push(id);
  }
  return claimed;
}
