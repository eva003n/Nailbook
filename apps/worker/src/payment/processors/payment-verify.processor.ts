import type { Job } from "bullmq";
import { syncPaymentStatus } from "@nailbook/core";
import { log as logger, prisma } from "../../lib/index.js";
import { queryPrompt } from "../daraja.js";
import { announce, saveResult } from "../record.js";

const log = logger.child({ module: "job:payment-verify" });
const MINUTE = 60_000;

export interface PaymentVerifyJobData {
  paymentId: string;
  checkoutRequestId: string;
  bookingId: string;
  attemptId?: string;
}

/** About 90 seconds after a prompt: if no result arrived, ask Daraja. */
export async function paymentVerifyProcessor(job: Job<PaymentVerifyJobData>): Promise<void> {
  const { checkoutRequestId, attemptId } = job.data;
  const answered = await prisma.paymentTransaction.findFirst({
    where: { checkoutRequestId, resultCode: { not: null } },
    select: { id: true },
  });
  if (answered) return;
  const { resultCode } = await queryPrompt(checkoutRequestId);
  const saved = await saveResult(checkoutRequestId, resultCode, { attemptId });
  log.info({ event: "payment_verify.done", checkoutRequestId, resultCode, change: saved.change }, "Checked prompt with Daraja");
}

/** Every 10 minutes: chase prompts that never got an answer. */
export async function reconcileStalePayments(now = new Date()): Promise<void> {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * MINUTE);

  const unanswered = await prisma.paymentTransaction.findMany({
    where: { resultCode: null, checkoutRequestId: { not: null }, createdAt: { lt: ago(10), gt: ago(24 * 60) } },
    orderBy: { createdAt: "asc" },
  });
  for (const prompt of unanswered) {
    const checkoutRequestId = prompt.checkoutRequestId!;
    const givingUp = prompt.createdAt < ago(120);
    try {
      const { resultCode } = await queryPrompt(checkoutRequestId);
      await saveResult(checkoutRequestId, resultCode);
    } catch (error) {
      log.error({ event: "reconciliation.failed", checkoutRequestId, error: String(error) }, "Could not check a prompt; trying again next time");
      if (givingUp) await askOwner(prompt.paymentId, checkoutRequestId);
    }
  }

  // Requested, but the prompt never reached Daraja. Bookings nobody tried to pay yet are left alone.
  const neverSent = await prisma.payment.findMany({
    where: { status: "PENDING", checkoutRequestId: null, phoneNumber: { not: null }, updatedAt: { lt: ago(10) } },
    select: { id: true, bookingId: true },
  });
  for (const { id, bookingId } of neverSent) await markPromptNotSent(id, bookingId, "EXPIRED");

  log.info({ event: "reconciliation.done", unanswered: unanswered.length, neverSent: neverSent.length }, "Payment sweep complete");
}

/** Two hours without an answer: we can't tell whether money moved, so a person must look. */
async function askOwner(paymentId: string, checkoutRequestId: string) {
  const reason = "M-Pesa never confirmed this prompt. Check your M-Pesa statement";
  const claimed = await prisma.payment.updateMany({
    where: { id: paymentId, checkoutRequestId, status: "PENDING" },
    data: { status: "IN_REVIEW", failureReason: reason },
  });
  if (claimed.count === 0) return;
  const { bookingId } = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, select: { bookingId: true } });
  await prisma.$transaction(async (tx) => {
    await syncPaymentStatus(tx, bookingId);
    // A person decides now, so the hold must not end by itself.
    await tx.booking.updateMany({ where: { id: bookingId, status: "PENDING" }, data: { holdExpiresAt: null } });
  });
  await announce({ paymentId, bookingId, change: "REVIEW", reason });
}

export async function markPromptNotSent(paymentId: string, bookingId: string, status: "EXPIRED" | "FAILED") {
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: paymentId, status: "PENDING", checkoutRequestId: null },
      data: { status, failureReason: "The M-Pesa prompt could not be sent" },
    });
    if (claimed.count > 0) await syncPaymentStatus(tx, bookingId);
  });
}
