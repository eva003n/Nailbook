/** Times held for clients who haven't paid their deposit yet. */
import type { Database } from "../../lib/prisma.js";

const MINUTE = 60_000;
/** How long after a hold ends we keep asking M-Pesa about a prompt before freeing the time anyway. */
export const HOLD_GRACE_MINUTES = 5;

/**
 * Holds that have run out. `unanswered` lists prompts M-Pesa hasn't answered:
 * ask about those first, because the client may just have paid.
 */
export async function findExpiredHolds(db: Database, now = new Date()) {
  const bookings = await db.booking.findMany({
    where: { status: "PENDING", holdExpiresAt: { lte: now } },
    select: {
      id: true, holdExpiresAt: true,
      payments: {
        where: { kind: "DEPOSIT" },
        select: { transactions: { where: { resultCode: null, checkoutRequestId: { not: null } }, select: { checkoutRequestId: true } } },
      },
    },
    orderBy: { holdExpiresAt: "asc" },
    take: 100,
  });
  return bookings.map((b) => {
    const unanswered = b.payments.flatMap((p) => p.transactions.map((t) => t.checkoutRequestId!));
    const overdue = b.holdExpiresAt!.getTime() + HOLD_GRACE_MINUTES * MINUTE <= now.getTime();
    return { bookingId: b.id, unanswered, canRelease: unanswered.length === 0 || overdue };
  });
}
