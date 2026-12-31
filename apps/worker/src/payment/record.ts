import { recordPaymentResult, type PaymentResult, type RecordedPayment } from "@nailbook/core";
import { prisma } from "../lib/prisma.js";
import { publishEvent } from "../lib/events.js";
import { notifications } from "../notification/service.js";
import { getFailureReason, getTerminalStatus } from "./utils/index.js";

type Details = Pick<PaymentResult, "attemptId" | "amountKes" | "receiptNumber" | "paidAt" | "rawCallback">;

/** Save a Daraja result, then tell people about it. */
export async function saveResult(checkoutRequestId: string, resultCode: number, details: Details = {}): Promise<RecordedPayment> {
  const recorded = await recordPaymentResult(prisma, {
    ...details,
    checkoutRequestId,
    resultCode,
    outcome: resultCode === 0 ? "SUCCESS" : getTerminalStatus(resultCode),
    resultDesc: getFailureReason(resultCode),
  });
  await announce(recorded);
  return recorded;
}

export async function announce({ change, bookingId, reason, deposit }: RecordedPayment): Promise<void> {
  if (change === "PAID" && deposit?.approved) {
    await notifications.notify("BOOKING_CONFIRMED", bookingId);
    await notifications.syncReminders(bookingId);
  } else if (change === "PAID") {
    await notifications.notify(deposit ? "DEPOSIT_RECEIVED" : "PAYMENT_RECEIVED", bookingId);
  }
  if (change === "REVIEW") {
    await notifications.notify("PAYMENT_REVIEW", bookingId, { reason, discriminator: String(Date.now()) });
  }
  if (change !== "UNCHANGED") await publishEvent("payment.completed", { bookingId });
}
