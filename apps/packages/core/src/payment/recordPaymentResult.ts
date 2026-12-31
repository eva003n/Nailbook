import type { Prisma } from "../generated/prisma/client.js";
import type { Database, DatabaseTransaction } from "../lib/prisma.js";

import { assertChairFree } from "../booking/application/BookingApplicationService.js";
import { BookingConflictError } from "../booking/domain/BookingConflictError.js";
import { loadRules } from "../services/settings.js";
import { syncPaymentStatus } from "./bookingPayments.js";

export type PaymentOutcome = "SUCCESS" | "FAILED" | "CANCELLED" | "EXPIRED" | "PENDING";

export interface PaymentResult {
  checkoutRequestId: string;
  /** Our own ID for the prompt, from the callback address. Finds the payment when M-Pesa never told us its ID */
  attemptId?: string | undefined;
  /** What M-Pesa said. PENDING means it is still working on it. */
  outcome: PaymentOutcome;
  resultCode: number;
  resultDesc: string;
  /** Only known from a callback; a status query doesn't return these */
  amountKes?: number | undefined;
  receiptNumber?: string | undefined;
  paidAt?: Date | undefined;
  rawCallback?: Prisma.InputJsonValue | undefined;
}

export interface RecordedPayment {
  paymentId: string;
  bookingId: string;
  /** PAID and REVIEW need a message to people; UPDATED and UNCHANGED don't */
  change: "PAID" | "REVIEW" | "UPDATED" | "UNCHANGED";
  reason?: string;
  /** Set when a deposit was paid */
  deposit?: { approved: boolean };
}

/** We don't know this prompt (yet): the result can arrive before the prompt is saved. */
export class UnknownCheckoutError extends Error {
  constructor(checkoutRequestId: string) {
    super(`No payment found for checkout ${checkoutRequestId}`);
    this.name = "UnknownCheckoutError";
  }
}

/**
 * Saves one M-Pesa result. Used for callbacks, status checks and the sweep.
 *
 * - Every result is recorded, whatever the booking's status.
 * - Money received is never recorded as failed. If something doesn't match,
 *   the payment goes to IN_REVIEW for a person to decide.
 * - A success can replace an earlier failure or expiry, never the reverse.
 * - The same result can arrive any number of times.
 * - A deposit ends the hold on the client's time. If the time was already
 *   freed, the booking comes back when the time is still free.
 */
export async function recordPaymentResult(db: Database, result: PaymentResult): Promise<RecordedPayment> {
  const found = await db.payment.findFirst({
    where: {
      OR: [
        { checkoutRequestId: result.checkoutRequestId },
        { transactions: { some: { checkoutRequestId: result.checkoutRequestId } } },
      ],
    },
    select: { id: true },
  });
  const attemptId = found ? undefined : result.attemptId;
  const unlinked = attemptId
    ? await db.paymentTransaction.findUnique({ where: { id: attemptId }, select: { paymentId: true } }) : null;
  const paymentId = found?.id ?? unlinked?.paymentId;
  if (!paymentId) throw new UnknownCheckoutError(result.checkoutRequestId);

  return db.$transaction(async (tx) => {
    // One result at a time per payment.
    await tx.$queryRaw`SELECT "id" FROM "payments" WHERE "id" = ${paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { booking: { select: { status: true, holdExpiresAt: true } }, transactions: { orderBy: { attemptNumber: "asc" } } },
    });
    const base = { paymentId: payment.id, bookingId: payment.bookingId };
    if (attemptId) await linkAttempt(tx, payment, attemptId, result.checkoutRequestId);
    if (result.outcome === "PENDING") return { ...base, change: "UNCHANGED" };

    const sameCheckout = payment.transactions.filter((t) => t.checkoutRequestId === result.checkoutRequestId);
    const recorded = sameCheckout.find((t) => t.resultCode === result.resultCode);
    const alreadyPaidHere = sameCheckout.some((t) => t.resultCode === 0);
    // A failure can't undo a success of the same prompt.
    if (result.outcome !== "SUCCESS" && (recorded || alreadyPaidHere)) return { ...base, change: "UNCHANGED" };

    // 1. Keep the evidence.
    const attempt = recorded ?? sameCheckout.find((t) => t.resultCode === null);
    const evidence = {
      resultCode: result.resultCode,
      resultDesc: result.resultDesc,
      ...(result.receiptNumber ? { mpesaReceiptNumber: result.receiptNumber } : {}),
      ...(result.rawCallback !== undefined ? { rawCallback: result.rawCallback } : {}),
    };
    if (attempt) {
      await tx.paymentTransaction.update({ where: { id: attempt.id }, data: evidence });
    } else {
      await tx.paymentTransaction.create({
        data: {
          ...evidence, paymentId: payment.id, checkoutRequestId: result.checkoutRequestId,
          attemptNumber: payment.transactions.length + 1,
        },
      });
    }

    const save = async (data: Prisma.PaymentUpdateInput & { status?: PaymentOutcome | "IN_REVIEW" }) => {
      await tx.payment.update({ where: { id: payment.id }, data });
      if (data.status) await syncPaymentStatus(tx, payment.bookingId);
    };

    // 2. Not paid. An older prompt's failure must not touch a newer attempt.
    if (result.outcome !== "SUCCESS") {
      const isCurrent = payment.checkoutRequestId === result.checkoutRequestId;
      if (!isCurrent || !["PENDING", "RECONCILING"].includes(payment.status)) return { ...base, change: "UNCHANGED" };
      await save({ status: result.outcome, failureReason: result.resultDesc });
      return { ...base, change: "UPDATED" };
    }

    // 3. Paid.
    const receiptTaken = result.receiptNumber
      ? await tx.payment.findFirst({ where: { mpesaReceiptNumber: result.receiptNumber, id: { not: payment.id } }, select: { id: true } })
      : null;
    const receipt = result.receiptNumber && !receiptTaken && !payment.mpesaReceiptNumber
      ? { mpesaReceiptNumber: result.receiptNumber } : {};
    const wrongAmount = result.amountKes !== undefined && result.amountKes !== payment.amountKes;

    // Cancelled only because the deposit was late, so it may still come back.
    const releasedHold = payment.kind === "DEPOSIT" && payment.booking.status === "CANCELLED" && payment.booking.holdExpiresAt !== null;

    let reason: string | undefined;
    if (wrongAmount) reason = `Expected KSh ${payment.amountKes}, received KSh ${result.amountKes}`;
    else if (receiptTaken) reason = `Receipt ${result.receiptNumber} is already used on another payment`;
    else if (!alreadyPaidHere) {
      if (payment.transactions.some((t) => t.resultCode === 0) || payment.status === "SUCCESS") {
        reason = "Paid more than once";
      } else if (payment.status === "REFUNDED") reason = "Money received after a refund";
      else if (releasedHold && payment.status !== "IN_REVIEW") {
        if (!(await restoreBooking(tx, payment.bookingId))) reason = "Paid too late, and the time was already taken";
      } else if (payment.booking.status === "CANCELLED") reason = "Paid after the booking was cancelled";
    }

    if (reason) {
      if (payment.status === "IN_REVIEW" && payment.failureReason === reason) return { ...base, change: "UNCHANGED" };
      await save({ ...receipt, status: "IN_REVIEW", failureReason: reason, completedAt: payment.completedAt ?? result.paidAt ?? new Date() });
      // Money arrived, so a person decides now. The hold must not end by itself.
      if (payment.booking.status === "PENDING") await tx.booking.update({ where: { id: payment.bookingId }, data: { holdExpiresAt: null } });
      return { ...base, change: "REVIEW", reason };
    }
    if (alreadyPaidHere || payment.status === "IN_REVIEW") {
      // Known already. A callback after a status check still adds the receipt number.
      if (receipt.mpesaReceiptNumber) await save(receipt);
      return { ...base, change: receipt.mpesaReceiptNumber ? "UPDATED" : "UNCHANGED" };
    }
    await save({ ...receipt, status: "SUCCESS", failureReason: null, completedAt: result.paidAt ?? new Date() });
    if (payment.kind !== "DEPOSIT") return { ...base, change: "PAID" };
    return { ...base, change: "PAID", deposit: { approved: await afterDeposit(tx, payment.bookingId) } };
  }, { maxWait: 10_000, timeout: 15_000 });
}

/** Gives a prompt that got no reply the ID M-Pesa used for it. Also updates `payment`, which was already read. */
async function linkAttempt(
  tx: DatabaseTransaction,
  payment: { id: string; checkoutRequestId: string | null; transactions: Array<{ id: string; checkoutRequestId: string | null }> },
  attemptId: string, checkoutRequestId: string,
): Promise<void> {
  const attempt = payment.transactions.find((t) => t.id === attemptId);
  if (attempt?.checkoutRequestId === checkoutRequestId) return; // the same result, a moment ago
  // One prompt has one ID, so a different one can't belong here.
  if (!attempt || attempt.checkoutRequestId !== null) throw new UnknownCheckoutError(checkoutRequestId);

  await tx.paymentTransaction.update({ where: { id: attemptId }, data: { checkoutRequestId } });
  attempt.checkoutRequestId = checkoutRequestId;
  if (payment.checkoutRequestId === null && payment.transactions.at(-1)?.id === attemptId) {
    await tx.payment.update({ where: { id: payment.id }, data: { checkoutRequestId } });
    payment.checkoutRequestId = checkoutRequestId;
  }
}

/** Ends the hold, and approves the booking if the owner switched that on. */
async function afterDeposit(tx: DatabaseTransaction, bookingId: string): Promise<boolean> {
  const { autoApprove } = await loadRules(tx);
  await tx.booking.update({ where: { id: bookingId }, data: { holdExpiresAt: null } });
  if (!autoApprove) return false;
  const { count } = await tx.booking.updateMany({ where: { id: bookingId, status: "PENDING" }, data: { status: "APPROVED" } });
  if (count === 0) return false;
  await recordStatus(tx, bookingId, "PENDING", "APPROVED", "The deposit was paid");
  return true;
}

/** Brings back a booking whose hold ran out, if its time, chair and technician are still free. */
async function restoreBooking(tx: DatabaseTransaction, bookingId: string): Promise<boolean> {
  const booking = await tx.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: { calendarEntries: true, services: { include: { service: { select: { category: true } } } } },
  });
  const entry = booking.calendarEntries[0];
  if (!entry || booking.deletedAt || booking.appointmentAt <= new Date()) return false;

  // Queue behind anyone booking this technician, then look.
  await tx.$queryRaw`SELECT "id" FROM "technicians" WHERE "id" = ${entry.technicianId} FOR NO KEY UPDATE`;
  const taken = await tx.calendarEntry.count({
    where: {
      technicianId: entry.technicianId, isActive: true, id: { not: entry.id },
      startsAt: { lt: entry.busyUntil }, busyUntil: { gt: entry.startsAt },
    },
  });
  if (taken > 0) return false;
  const { pedicureChairs } = await loadRules(tx);
  if (pedicureChairs !== null && booking.services.some((s) => s.service.category === "PEDICURE")) {
    try {
      await assertChairFree(tx, pedicureChairs, entry.startsAt, entry.busyUntil, bookingId);
    } catch (error) {
      if (error instanceof BookingConflictError) return false;
      throw error;
    }
  }
  await tx.booking.update({ where: { id: bookingId }, data: { status: "PENDING" } });
  await recordStatus(tx, bookingId, "CANCELLED", "PENDING", "The deposit arrived late, and the time was still free");
  return true;
}

async function recordStatus(
  tx: DatabaseTransaction, bookingId: string, fromStatus: "PENDING" | "CANCELLED", toStatus: "PENDING" | "APPROVED", reason: string,
) {
  await tx.bookingStatusHistory.create({ data: { bookingId, fromStatus, toStatus, actorType: "SYSTEM", reason } });
  await tx.auditLog.create({
    data: {
      entityType: "Booking", entityId: bookingId, action: `booking.${toStatus.toLowerCase()}`, actorType: "SYSTEM",
      before: { status: fromStatus }, after: { status: toStatus, reason },
    },
  });
}
