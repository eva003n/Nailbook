import { addDays, fromNairobi, nairobiDate, nairobiDayBounds } from "@nailbook/core";
import { prisma } from "../../../shared/lib/index.js";

/** A prompt without an answer for this long is a delivery problem, not a client typing their PIN. */
const STALE_PROMPT_MS = 10 * 60 * 1000;

/** What every staff member may see. */
async function getCounts() {
  const { start, end } = nairobiDayBounds();
  const [todayBookingsCount, pendingCount] = await Promise.all([
    prisma.booking.count({
      where: { deletedAt: null, appointmentAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "NO_SHOW"] } },
    }),
    // Still waiting for a deposit means there is nothing to approve yet.
    prisma.booking.count({ where: { deletedAt: null, status: "PENDING", holdExpiresAt: null } }),
  ]);
  return { todayBookingsCount, pendingCount };
}

/** Money received in a period. Older cash payments have no payment time, so their appointment counts. */
async function received(from: Date, to: Date, cashOnly = false): Promise<number> {
  const range = { gte: from, lt: to };
  const { _sum } = await prisma.payment.aggregate({
    where: {
      status: "SUCCESS",
      OR: [{ completedAt: range }, { completedAt: null, booking: { appointmentAt: range } }],
      ...(cashOnly ? { metadata: { path: ["method"], equals: "CASH" } } : {}),
    },
    _sum: { amountKes: true },
  });
  return _sum.amountKes ?? 0;
}

/** Salon income: owner only. */
async function getMoney() {
  const now = new Date();
  const today = nairobiDate(now);
  const { start, end } = nairobiDayBounds(today);
  const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  const monday = fromNairobi(addDays(today, -((weekday + 6) % 7)));
  const monthStart = fromNairobi(`${today.slice(0, 8)}01`);
  const stale = {
    status: "PENDING" as const, phoneNumber: { not: null }, updatedAt: { lt: new Date(now.getTime() - STALE_PROMPT_MS) },
  };

  const [todayRevenueKes, todayCashKes, weekRevenueKes, monthRevenueKes, unpaid, reviewCount, stuckPaymentsCount, oldest, refundsDue] = await Promise.all([
    received(start, end),
    received(start, end, true),
    received(monday, end),
    received(monthStart, end),
    prisma.payment.aggregate({
      where: {
        status: { in: ["PENDING", "FAILED", "CANCELLED", "EXPIRED"] },
        booking: { deletedAt: null, holdExpiresAt: null, status: { notIn: ["CANCELLED", "NO_SHOW"] } },
      },
      _sum: { amountKes: true },
    }),
    prisma.payment.count({ where: { status: "IN_REVIEW" } }),
    prisma.payment.count({ where: stale }),
    prisma.payment.findFirst({ where: stale, orderBy: { updatedAt: "asc" }, select: { updatedAt: true } }),
    prisma.refund.aggregate({ where: { status: "DUE" }, _count: true, _sum: { amountKes: true } }),
  ]);
  return {
    todayRevenueKes, todayCashKes, weekRevenueKes, monthRevenueKes,
    unpaidKes: unpaid._sum.amountKes ?? 0,
    reviewCount,
    refundsDueCount: refundsDue._count,
    refundsDueKes: refundsDue._sum.amountKes ?? 0,
    reconciliation: { stuckPaymentsCount, oldestStuckPaymentAt: oldest?.updatedAt.toISOString() ?? null },
  };
}

export const dashboardService = {
  async getStats(role: "OWNER" | "STAFF" | "RECEPTIONIST") {
    if (role !== "OWNER") return getCounts();
    const [counts, money] = await Promise.all([getCounts(), getMoney()]);
    return { ...counts, ...money };
  },
};
