import { currentPayment, JOB_NAMES, syncPaymentStatus } from "@nailbook/core";
import { prisma } from "../../../shared/lib/index.js";

import { paymentQueue } from "../../../shared/lib/index.js";
import { logger } from "../../../shared/lib/logger.js";
import { parseCsvFilter, parseSort } from "../../../shared/utils/pagination.js";
import { clientOf, WALK_IN_CONTACT } from "../bookings/bookings.client.js";
import { ownBookings, type Viewer } from "../bookings/bookings.access.js";

const log = logger.child({ module: "payments" });
import {
  ConflictError,
  PaymentNotAllowedError,
  InvalidPaymentStatusTransitionError,
  NotFoundError,
} from "../../../shared/types/errors.js";

const PAYABLE_BOOKINGS: string[] = ["APPROVED", "RESCHEDULED", "COMPLETED"];
/** How long a prompt stays on the client's phone. */
const PROMPT_LIFETIME_MS = 90_000;

interface PaymentState {
  status: string;
  phoneNumber: string | null;
  updatedAt: Date;
}

/** A prompt may still be on the client's phone. */
export function isPromptOpen(payment: PaymentState): boolean {
  return (
    payment.status === "PENDING" && payment.phoneNumber !== null && Date.now() - payment.updatedAt.getTime() < PROMPT_LIFETIME_MS
  );
}

/** Not paid, not being checked by a person, and no prompt already open. */
export function canRequestPrompt(payment: PaymentState): boolean {
  return ["PENDING", "FAILED", "CANCELLED", "EXPIRED"].includes(payment.status) && !isPromptOpen(payment);
}

/** Approved bookings, and new ones whose time is held until the deposit is paid. */
export function isPayable(booking: { status: string; holdExpiresAt: Date | null }): boolean {
  const isHeld = booking.status === "PENDING" && booking.holdExpiresAt !== null && booking.holdExpiresAt > new Date();
  return isHeld || PAYABLE_BOOKINGS.includes(booking.status);
}

/** A walk-in has no client record, so the name comes from the waiting list. */
const withClient = <B extends Parameters<typeof clientOf>[0], T extends { booking: B }>(row: T) => {
  const { walkIn: _, ...booking } = row.booking;
  return { ...row, booking: { ...booking, customer: clientOf(row.booking) } };
};

/** The same for lists of payments, which never show a client's number. */
const withClientName = <B extends Parameters<typeof clientOf>[0], T extends { booking: B }>(row: T) => {
  const { booking, ...payment } = withClient<B, T>(row);
  const { id, name } = booking.customer;
  return { ...payment, booking: { ...booking, customer: { id, name } } };
};

export const paymentsService = {
  /** Asks for an M-Pesa prompt. The worker sends it and records the result. */
  async initiateStkPush(bookingId: string, phoneNumber: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { payments: true } });
    if (!booking || booking.deletedAt) throw new NotFoundError("Booking");
    if (!isPayable(booking)) {
      throw new PaymentNotAllowedError(
        booking.holdExpiresAt ? "The time to pay the deposit has ended. Please book again" : "This booking can be paid once the salon approves it",
      );
    }

    const payment = currentPayment(booking.payments) ?? (await prisma.payment.create({ data: { bookingId, amountKes: booking.priceKes } }));
    if (!canRequestPrompt(payment)) {
      throw payment.status === "PENDING"
        ? new ConflictError("PAYMENT_IN_PROGRESS", "A prompt was just sent. Check the phone, or try again in a minute")
        : new PaymentNotAllowedError(
            payment.status === "IN_REVIEW" ? "The salon is checking a payment for this booking" : "This booking is already paid",
          );
    }

    // Claim it, so two people pressing Pay together send one prompt. Earlier
    // prompts stay in the transactions, so a late result is still recorded.
    const claimed = await prisma.payment.updateManyAndReturn({
      where: { id: payment.id, status: payment.status, updatedAt: payment.updatedAt },
      data: { status: "PENDING", checkoutRequestId: null, phoneNumber, failureReason: null, completedAt: null },
    });
    if (!claimed[0]) throw new ConflictError("PAYMENT_IN_PROGRESS", "A prompt was just sent. Check the phone, or try again in a minute");
    await prisma.$transaction((tx) => syncPaymentStatus(tx, bookingId));

    try {
      await paymentQueue.add(
        JOB_NAMES.STK_PUSH,
        { bookingId, paymentId: payment.id, phoneNumber, amount: payment.amountKes, accountReference: booking.reference },
        {
          jobId: `stkpush.${payment.id}.${claimed[0].updatedAt.getTime()}`,
          attempts: 3, // "retried up to twice"
          backoff: { type: "fixed", delay: 10_000 },
        },
      );
    } catch (error) {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED", failureReason: "The prompt could not be sent" } });
      await prisma.$transaction((tx) => syncPaymentStatus(tx, bookingId));
      throw error;
    }

    log.info({ event: "stk_push.enqueued", bookingId, paymentId: payment.id }, "M-Pesa prompt requested");
    return { paymentId: payment.id, checkoutRequestId: null, message: "Payment request queued. The prompt will arrive shortly." };
  },

  async list(params: {
    page: number;
    limit: number;
    status: string | undefined;
    kind: "DEPOSIT" | "BALANCE" | "FULL" | undefined;
    from: string | undefined;
    to: string | undefined;
    customerId: string | undefined;
    search: string | undefined;
    sort: string | undefined;
  }) {
    const { page, limit, status, kind, from, to, customerId, search, sort } = params;
    const skip = (page - 1) * limit;
    const { orderBy } = parseSort(sort, ["createdAt", "completedAt"], "createdAt:desc");

    const bookingWhere: Record<string, unknown> = {};
    const paymentWhere: Record<string, unknown> = {};

    if (status) {
      paymentWhere.status = { in: parseCsvFilter(status) };
    }

    if (kind) paymentWhere.kind = kind;

    if (customerId) {
      bookingWhere.customerId = customerId;
    }

    if (search) {
      paymentWhere.OR = [
        { mpesaReceiptNumber: { contains: search, mode: "insensitive" } },
        { booking: { reference: { contains: search, mode: "insensitive" } } },
        { booking: { customer: { name: { contains: search, mode: "insensitive" } } } },
        { booking: { walkIn: { name: { contains: search, mode: "insensitive" } } } },
      ];
    }

    if (from || to) {
      const dateFilter: Record<string, Date> = {};
      if (from) dateFilter.gte = new Date(from);
      if (to) dateFilter.lte = new Date(to);
      bookingWhere.appointmentAt = dateFilter;
    }

    const hasBookingFilter = Object.keys(bookingWhere).length > 0;
    const paymentWhereClause: Record<string, unknown> = {
      ...paymentWhere,
      // A cancelled or missed visit that was never paid is not money to collect.
      NOT: {
        status: { in: ["PENDING", "FAILED", "CANCELLED", "EXPIRED"] },
        booking: { status: { in: ["CANCELLED", "NO_SHOW"] } },
      },
    };
    if (hasBookingFilter) {
      paymentWhereClause.booking = bookingWhere;
    }

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where: paymentWhereClause,
        include: {
          booking: {
            select: {
              id: true,
              reference: true,
              appointmentAt: true,
              customer: { select: { id: true, name: true } },
              walkIn: WALK_IN_CONTACT,
              services: {
                select: {
                  service: { select: { id: true, name: true } },
                },
                take: 1,
              },
            },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      prisma.payment.count({ where: paymentWhereClause }),
    ]);

    return { payments: payments.map(withClientName), total, page, limit };
  },

  /** Technicians find only payments for their own bookings. */
  async getById(id: string, viewer: Viewer) {
    const payment = await prisma.payment.findFirst({
      where: { id, booking: ownBookings(viewer) },
      include: {
        transactions: {
          orderBy: { createdAt: "asc" },
        },
        booking: {
          select: {
            id: true,
            reference: true,
            customer: { select: { id: true, name: true } },
            walkIn: WALK_IN_CONTACT,
            services: {
              select: {
                service: { select: { id: true, name: true } },
              },
              take: 1,
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundError("Payment");
    }

    return withClientName(payment);
  },

  /** Money to give back, oldest first. */
  async listRefunds(status: "DUE" | "PAID") {
    const refunds = await prisma.refund.findMany({
      where: { status },
      include: {
        payment: { select: { id: true, kind: true, mpesaReceiptNumber: true, phoneNumber: true } },
        booking: { select: { id: true, reference: true, appointmentAt: true, customer: { select: { id: true, name: true, phone: true } }, walkIn: WALK_IN_CONTACT } },
        paidBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 200,
    });
    return refunds.map(withClient);
  },

  /** Records a refund the owner has already made. It doesn't send money. */
  async refund(id: string, userId: string, reason?: string) {
    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      throw new NotFoundError("Payment");
    }
    if (payment.status !== "SUCCESS" && payment.status !== "IN_REVIEW") {
      throw new InvalidPaymentStatusTransitionError(payment.status, "refund");
    }

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.payment.updateMany({
        where: { id, status: payment.status },
        data: { status: "REFUNDED", ...(reason ? { failureReason: reason } : {}) },
      });
      if (claimed.count === 0) throw new InvalidPaymentStatusTransitionError("REFUNDED", "refund");
      // Tick it off the list of refunds due, or record one nobody had asked for.
      const paid = { status: "PAID" as const, paidById: userId, paidAt: new Date(), ...(reason ? { reason } : {}) };
      const due = await tx.refund.updateMany({ where: { paymentId: id, status: "DUE" }, data: paid });
      if (due.count === 0) {
        await tx.refund.create({
          data: { reason: "Refunded by the owner", ...paid, bookingId: payment.bookingId, paymentId: id, amountKes: payment.amountKes },
        });
      }
      if (payment.kind === "DEPOSIT") await tx.booking.update({ where: { id: payment.bookingId }, data: { depositKept: false } });
      await syncPaymentStatus(tx, payment.bookingId);
      await tx.auditLog.create({
        data: {
          entityType: "Payment", entityId: id, action: "payment.refunded", actorType: "OWNER", actorId: userId,
          before: { status: payment.status }, after: { status: "REFUNDED", amountKes: payment.amountKes, reason: reason ?? null },
        },
      });
    });

    return this.getById(id, { role: "OWNER", userId });
  },
};
