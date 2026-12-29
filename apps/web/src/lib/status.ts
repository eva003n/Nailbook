import type { Booking, BookingStatus } from "@/lib/schemas";

export type BadgeTone = "success" | "warning" | "error" | "neutral" | "info";

interface StatusDisplay {
  tone: BadgeTone;
  label: string;
}

/** Bookings rescheduled before this release carry RESCHEDULED. They are confirmed bookings. */
export function isConfirmed(status: BookingStatus): boolean {
  return status === "APPROVED" || status === "RESCHEDULED";
}

/** Still going to happen. */
export function isOpen(status: BookingStatus): boolean {
  return status === "PENDING" || isConfirmed(status);
}

export function bookingStatusDisplay(status: string): StatusDisplay {
  switch (status) {
    case "PENDING":
      return { tone: "warning", label: "Waiting for approval" };
    case "AWAITING_DEPOSIT":
      return { tone: "warning", label: "Waiting for deposit" };
    case "APPROVED":
    case "RESCHEDULED":
      return { tone: "info", label: "Confirmed" };
    case "COMPLETED":
      return { tone: "success", label: "Completed" };
    case "CANCELLED":
      return { tone: "error", label: "Cancelled" };
    case "NO_SHOW":
      return { tone: "error", label: "No-show" };
    default:
      return { tone: "neutral", label: status };
  }
}

/** A failed or expired prompt still means one thing to the salon: not paid. */
export function paymentStatusDisplay(status: string): StatusDisplay {
  switch (status) {
    case "SUCCESS":
      return { tone: "success", label: "Paid" };
    case "DEPOSIT_PAID":
      return { tone: "info", label: "Deposit paid" };
    case "IN_REVIEW":
    case "RECONCILING":
      return { tone: "warning", label: "In review" };
    case "REFUNDED":
      return { tone: "neutral", label: "Refunded" };
    default:
      return { tone: "neutral", label: "Unpaid" };
  }
}

interface Deposited {
  status: string;
  paymentStatus: string;
  depositPaid: boolean;
  awaitingDeposit: boolean;
}

/** The two badges of a booking, which say more once a deposit is involved. */
export function badgeStatuses({ status, paymentStatus, depositPaid, awaitingDeposit }: Deposited): { booking: string; payment: string } {
  const restUnpaid = ["PENDING", "FAILED", "CANCELLED", "EXPIRED"].includes(paymentStatus);
  return {
    booking: awaitingDeposit && status === "PENDING" ? "AWAITING_DEPOSIT" : status,
    payment: depositPaid && restUnpaid ? "DEPOSIT_PAID" : paymentStatus,
  };
}

/** The same, for a full booking. */
export function bookingBadges(booking: Booking) {
  return badgeStatuses({
    ...booking,
    depositPaid: booking.payments.some((p) => p.kind === "DEPOSIT" && p.status === "SUCCESS"),
    awaitingDeposit: booking.holdExpiresAt !== null,
  });
}

export function canBePaid(bookingStatus: BookingStatus, paymentStatus: string): boolean {
  return (
    (isConfirmed(bookingStatus) || bookingStatus === "COMPLETED") &&
    ["PENDING", "FAILED", "CANCELLED", "EXPIRED"].includes(paymentStatus)
  );
}
