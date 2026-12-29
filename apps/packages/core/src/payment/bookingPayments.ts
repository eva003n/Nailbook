/** A booking has one payment (full price), or a deposit and a balance. */
import type { DatabaseTransaction } from "../lib/prisma.js";

const ORDER: Record<string, number> = { DEPOSIT: 0, FULL: 1, BALANCE: 2 };
const SETTLED = ["SUCCESS", "REFUNDED"];
/** Bookings that won't be paid any further. */
const CLOSED = ["CANCELLED", "NO_SHOW"];

/**
 * The payment that matters now: the first one still to be paid, or the last
 * one once everything is. On a closed booking, the one that was paid.
 */
export function currentPayment<T extends { kind: string; status: string }>(payments: T[], bookingStatus?: string): T | null {
  const sorted = [...payments].sort((a, b) => (ORDER[a.kind] ?? 9) - (ORDER[b.kind] ?? 9));
  if (bookingStatus && CLOSED.includes(bookingStatus)) {
    return sorted.find((p) => p.status === "IN_REVIEW") ?? sorted.find((p) => SETTLED.includes(p.status)) ?? sorted[0] ?? null;
  }
  return sorted.find((p) => !SETTLED.includes(p.status)) ?? sorted.at(-1) ?? null;
}

/** Money received and not given back. */
export const paidKes = (payments: Array<{ status: string; amountKes: number }>): number =>
  payments.filter((p) => p.status === "SUCCESS").reduce((sum, p) => sum + p.amountKes, 0);

/** Keeps the booking's own payment status in step. Call after changing a payment or closing a booking. */
export async function syncPaymentStatus(tx: DatabaseTransaction, bookingId: string): Promise<void> {
  const booking = await tx.booking.findUniqueOrThrow({
    where: { id: bookingId }, select: { status: true, payments: { select: { kind: true, status: true } } },
  });
  const current = currentPayment(booking.payments, booking.status);
  if (current) await tx.booking.update({ where: { id: bookingId }, data: { paymentStatus: current.status } });
}

/** Puts every payment received for a booking on the list of refunds due, except the ones the salon keeps. */
export async function requestRefunds(tx: DatabaseTransaction, bookingId: string, reason: string, keep: string[] = []): Promise<number> {
  const paid = await tx.payment.findMany({
    where: { bookingId, status: "SUCCESS", refunds: { none: { status: "DUE" } } },
  });
  const due = paid.filter((p) => !keep.includes(p.kind));
  await tx.refund.createMany({ data: due.map((p) => ({ bookingId, paymentId: p.id, amountKes: p.amountKes, reason })) });
  return due.reduce((sum, p) => sum + p.amountKes, 0);
}
