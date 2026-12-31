import type { Booking, BookingHistory, BookingMessage } from "@/lib/schemas";
import { formatWhen } from "@/lib/format";

function historyLabel(entry: BookingHistory): string {
  const byClient = entry.actorType === "CUSTOMER";
  if (entry.metadata?.movedTo) {
    const who = byClient ? "the client" : "the salon";
    // The same time means only the technician changed.
    if (entry.metadata.movedTo === entry.metadata.movedFrom) return `Technician changed by ${who}`;
    return `Rescheduled to ${formatWhen(entry.metadata.movedTo)} by ${who}`;
  }
  switch (entry.toStatus) {
    case "PENDING":
      return byClient ? "Booked on the website" : "Booked by the salon";
    case "APPROVED":
      return "Approved";
    case "RESCHEDULED":
      return "Rescheduled";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return byClient ? "Cancelled by the client" : "Cancelled by the salon";
    case "NO_SHOW":
      return "Marked as a no-show";
  }
}

export interface TimelineRow {
  key: string;
  label: string;
  detail?: string;
  at: string;
}

/** What happened to a booking, oldest first. */
export function bookingTimeline(booking: Booking): TimelineRow[] {
  // A walk-in was never booked: their first line is when they started.
  const isWalkIn = booking.source === "WALK_IN";
  const rows: TimelineRow[] = (booking.statusHistory ?? []).map((entry) => ({
    key: entry.id,
    label: isWalkIn && entry.fromStatus === null ? "Walked in" : historyLabel(entry),
    detail: entry.reason ?? undefined,
    at: entry.createdAt,
  }));
  if (!rows.some((r) => r.label.startsWith("Booked") || r.label === "Walked in")) {
    rows.push({ key: "created", label: isWalkIn ? "Walked in" : "Booked", at: booking.createdAt });
  }
  const payments = booking.payments.length > 0 ? booking.payments : booking.payment ? [booking.payment] : [];
  for (const p of payments) {
    if (!p.completedAt || (p.status !== "SUCCESS" && p.status !== "REFUNDED")) continue;
    const what = p.kind === "DEPOSIT" ? "Deposit paid" : "Paid";
    rows.push({ key: `paid-${p.id}`, label: p.mpesaReceiptNumber ? `${what}, M-Pesa ${p.mpesaReceiptNumber}` : `${what} at the salon`, at: p.completedAt });
  }
  if (booking.acceptedPolicy) rows.push({ key: "rules", label: "Cancellation rules accepted", at: booking.acceptedPolicy.acceptedAt });
  return rows.sort((a, b) => a.at.localeCompare(b.at));
}

const MESSAGE_NAMES: Record<string, string> = {
  APPOINTMENT_REMINDER: "Reminder",
  BOOKING_CONFIRMED: "Confirmation",
  BOOKING_CANCELLED: "Cancellation",
  BOOKING_RESCHEDULED: "Booking change",
  BOOKING_CREATED: "Request received",
  BOOKING_PENDING_CONFIRMATION: "Request received",
  BOOKING_DELAYED: "Running late",
  DEPOSIT_RECEIVED: "Deposit received",
};

export function messageName(message: BookingMessage): string {
  return `${MESSAGE_NAMES[message.type] ?? "Message"} by ${message.channel === "SMS" ? "SMS" : "email"}`;
}

export function messageState(message: BookingMessage): { label: string; tone: "success" | "error" | "neutral" } {
  switch (message.status) {
    case "SENT":
    case "DELIVERED":
    case "READ":
      return { label: "Sent", tone: "success" };
    case "FAILED":
    case "DEAD_LETTER":
      return { label: "Not sent", tone: "error" };
    default:
      return { label: "Planned", tone: "neutral" };
  }
}
