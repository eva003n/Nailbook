import type { PublicBooking } from "@/lib/schemas";

/** Rounded up to a whole shilling, as the API does. */
export const depositFor = (priceKes: number, percent: number): number => Math.ceil((priceKes * percent) / 100);

/**
 * Where a client is with their deposit.
 * paid: nothing left to do. sent: the prompt is on their phone. checking: wait, don't pay again.
 * failed: they can try again. expired: the time is free for others. late: paid after it was freed.
 */
export type DepositState = "none" | "paid" | "sent" | "checking" | "failed" | "expired" | "late";

export function depositState(booking: PublicBooking): DepositState {
  const { deposit, status, paymentStatus } = booking;
  if (!deposit) return "none";
  if (status === "CANCELLED") return paymentStatus === "IN_REVIEW" ? "late" : "expired";
  if (deposit.isPaid) return "paid";
  if (paymentStatus === "IN_REVIEW" || paymentStatus === "RECONCILING") return "checking";
  if (booking.promptOpen) return "sent";
  return booking.canPay ? "failed" : "checking";
}
