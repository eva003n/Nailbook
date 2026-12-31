/** Every M-Pesa result is recorded, once, whatever the booking's status. */
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { recordPaymentResult, UnknownCheckoutError, type PaymentResult } from "@nailbook/core";
import {
  authHeader, clearAll, createBooking, createBusinessHours, createCustomer, createService, createTestApp, createUser,
} from "../../../../test/helpers.js";
import { paymentQueue } from "../../../shared/lib/index.js";
import { prisma } from "../../../shared/lib/prisma.js";

const app = createTestApp();
let bookingId: string;

async function sendPrompt(checkoutRequestId: string) {
  const payment = await prisma.payment.update({
    where: { bookingId_kind: { bookingId, kind: "FULL" } }, data: { checkoutRequestId, phoneNumber: "254712345678", status: "PENDING" },
  });
  const attemptNumber = (await prisma.paymentTransaction.count({ where: { paymentId: payment.id } })) + 1;
  await prisma.paymentTransaction.create({ data: { paymentId: payment.id, attemptNumber, checkoutRequestId } });
}

const paid = (checkoutRequestId: string, extra: Partial<PaymentResult> = {}): PaymentResult => ({
  checkoutRequestId, outcome: "SUCCESS", resultCode: 0, resultDesc: "ok", amountKes: 1500, receiptNumber: "NLJ7RT61SV", ...extra,
});
const failed = (checkoutRequestId: string, extra: Partial<PaymentResult> = {}): PaymentResult => ({
  checkoutRequestId, outcome: "CANCELLED", resultCode: 1032, resultDesc: "cancelled", ...extra,
});
const state = async () => {
  const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { payments: true } });
  const payment = booking.payments[0]!;
  return { payment: payment.status, booking: booking.paymentStatus, receipt: payment.mpesaReceiptNumber, reason: payment.failureReason };
};

beforeEach(async () => {
  await clearAll();
  await createUser();
  await createBusinessHours();
  await createCustomer();
  await createService();
  bookingId = (await createBooking({ status: "APPROVED" })).id;
});

describe("recording M-Pesa results", () => {
  it.each(["APPROVED", "RESCHEDULED", "COMPLETED", "NO_SHOW", "PENDING"] as const)("records a payment on a booking that is %s", async (status) => {
    await prisma.booking.update({ where: { id: bookingId }, data: { status } });
    await sendPrompt("c1");
    expect((await recordPaymentResult(prisma, paid("c1"))).change).toBe("PAID");
    expect(await state()).toEqual({ payment: "SUCCESS", booking: "SUCCESS", receipt: "NLJ7RT61SV", reason: null });
  });

  it("the same result twice, even at once, changes nothing", async () => {
    await sendPrompt("c1");
    const results = await Promise.all(Array.from({ length: 5 }, () => recordPaymentResult(prisma, paid("c1"))));
    expect(results.filter((r) => r.change === "PAID")).toHaveLength(1);
    expect((await state()).payment).toBe("SUCCESS");
    expect(await prisma.paymentTransaction.count()).toBe(1);
  });

  it("a wrong amount goes to review, never to failed", async () => {
    await sendPrompt("c1");
    const result = await recordPaymentResult(prisma, paid("c1", { amountKes: 100 }));
    expect(result).toMatchObject({ change: "REVIEW", reason: "Expected KSh 1500, received KSh 100" });
    expect(await state()).toMatchObject({ payment: "IN_REVIEW", booking: "IN_REVIEW", receipt: "NLJ7RT61SV" });
  });

  it("a late success replaces a failure, but a late failure never replaces a success", async () => {
    await sendPrompt("c1");
    await recordPaymentResult(prisma, failed("c1", { outcome: "EXPIRED", resultCode: 1037 }));
    expect((await state()).payment).toBe("EXPIRED");
    await recordPaymentResult(prisma, paid("c1"));
    expect((await state()).payment).toBe("SUCCESS");
    await recordPaymentResult(prisma, failed("c1"));
    expect((await state()).payment).toBe("SUCCESS");
  });

  it("the first prompt's result still counts after a second prompt", async () => {
    await sendPrompt("c1");
    await sendPrompt("c2");
    await recordPaymentResult(prisma, failed("c1"));
    expect((await state()).payment).toBe("PENDING"); // the second prompt is still open
    await recordPaymentResult(prisma, paid("c1", { receiptNumber: "FIRST" }));
    expect((await state()).payment).toBe("SUCCESS");
  });

  it("paying twice goes to review", async () => {
    await sendPrompt("c1");
    await sendPrompt("c2");
    await recordPaymentResult(prisma, paid("c1", { receiptNumber: "FIRST" }));
    const second = await recordPaymentResult(prisma, paid("c2", { receiptNumber: "SECOND" }));
    expect(second).toMatchObject({ change: "REVIEW", reason: "Paid more than once" });
    expect((await state()).receipt).toBe("FIRST");
  });

  it("money for a cancelled booking goes to review", async () => {
    await sendPrompt("c1");
    await prisma.booking.update({ where: { id: bookingId }, data: { status: "CANCELLED" } });
    expect((await recordPaymentResult(prisma, paid("c1"))).change).toBe("REVIEW");
  });

  it("adds the receipt when the status check answered before the callback", async () => {
    await sendPrompt("c1");
    await recordPaymentResult(prisma, paid("c1", { receiptNumber: undefined, amountKes: undefined }));
    expect(await state()).toMatchObject({ payment: "SUCCESS", receipt: null });
    await recordPaymentResult(prisma, paid("c1"));
    expect(await state()).toMatchObject({ payment: "SUCCESS", receipt: "NLJ7RT61SV" });
  });

  it("'still processing' changes nothing, and an unknown prompt is an error to retry", async () => {
    await sendPrompt("c1");
    await recordPaymentResult(prisma, failed("c1", { outcome: "PENDING", resultCode: 4999 }));
    expect((await state()).payment).toBe("PENDING");
    await expect(recordPaymentResult(prisma, paid("nope"))).rejects.toBeInstanceOf(UnknownCheckoutError);
  });
});

describe("asking for a prompt", () => {
  const push = () =>
    request(app).post("/api/v1/payments/stk-push").set(authHeader()).set("Idempotency-Key", crypto.randomUUID())
      .send({ bookingId, phoneNumber: "254712345678" });
  const jobs = async () => {
    return paymentQueue.getJobs(["waiting", "delayed", "prioritized"]);
  };

  it("two people pressing Pay together send one prompt", async () => {
    const results = await Promise.all([push(), push(), push()]);
    expect(results.map((r) => r.status).sort()).toEqual([202, 409, 409]);
    expect(await jobs()).toHaveLength(1);
  });

  it("a second prompt really is sent after the first one failed", async () => {
    expect((await push()).status).toBe(202);
    await prisma.payment.update({ where: { bookingId_kind: { bookingId, kind: "FULL" } }, data: { status: "CANCELLED" } });
    expect((await push()).status).toBe(202);
    expect(await jobs()).toHaveLength(2);
    expect((await state()).payment).toBe("PENDING");
  });

  it("a paid booking can't be paid again, by prompt or cash", async () => {
    await sendPrompt("c1");
    await recordPaymentResult(prisma, paid("c1"));
    expect((await push()).status).toBe(422);
    const cash = await request(app).post(`/api/v1/bookings/${bookingId}/mark-paid`).set(authHeader()).send({ method: "CASH" });
    expect(cash.body.error.code).toBe("ALREADY_PAID");
  });

  it("the owner can settle a payment in review", async () => {
    await sendPrompt("c1");
    await recordPaymentResult(prisma, paid("c1", { amountKes: 100 }));
    const res = await request(app).post(`/api/v1/bookings/${bookingId}/mark-paid`).set(authHeader()).send({ method: "CASH" });
    expect(res.status).toBe(200);
    expect(await state()).toMatchObject({ payment: "SUCCESS", receipt: "NLJ7RT61SV", reason: null });
  });
});

describe("a prompt M-Pesa never confirmed", () => {
  /** What the worker leaves behind when Daraja doesn't reply: an attempt without M-Pesa's ID. */
  async function sendUnanswered() {
    const payment = await prisma.payment.update({
      where: { bookingId_kind: { bookingId, kind: "FULL" } }, data: { checkoutRequestId: null, phoneNumber: "254712345678", status: "PENDING" },
    });
    const attemptNumber = (await prisma.paymentTransaction.count({ where: { paymentId: payment.id } })) + 1;
    return (await prisma.paymentTransaction.create({ data: { paymentId: payment.id, attemptNumber } })).id;
  }

  it("is matched by our own ID, once, however often the result arrives", async () => {
    const attemptId = await sendUnanswered();
    await expect(recordPaymentResult(prisma, paid("c1"))).rejects.toThrow(UnknownCheckoutError);
    const results = await Promise.all(Array.from({ length: 5 }, () => recordPaymentResult(prisma, paid("c1", { attemptId }))));
    expect(results.filter((r) => r.change === "PAID")).toHaveLength(1);
    expect(await state()).toEqual({ payment: "SUCCESS", booking: "SUCCESS", receipt: "NLJ7RT61SV", reason: null });
    expect(await prisma.paymentTransaction.findMany()).toMatchObject([{ id: attemptId, checkoutRequestId: "c1", resultCode: 0 }]);
  });

  it("shows when the client cancelled it", async () => {
    const attemptId = await sendUnanswered();
    expect((await recordPaymentResult(prisma, failed("c1", { attemptId }))).change).toBe("UPDATED");
    expect((await state()).payment).toBe("CANCELLED");
  });

  it("is still recorded after it was marked as expired", async () => {
    const attemptId = await sendUnanswered();
    await prisma.payment.updateMany({ data: { status: "EXPIRED" } });
    expect((await recordPaymentResult(prisma, paid("c1", { attemptId }))).change).toBe("PAID");
  });

  it("never takes a second M-Pesa ID, or an ID nobody sent", async () => {
    const attemptId = await sendUnanswered();
    await recordPaymentResult(prisma, failed("c1", { attemptId }));
    await expect(recordPaymentResult(prisma, paid("c2", { attemptId }))).rejects.toThrow(UnknownCheckoutError);
    await expect(recordPaymentResult(prisma, paid("c3", { attemptId: randomUUID() }))).rejects.toThrow(UnknownCheckoutError);
    expect((await state()).payment).toBe("CANCELLED");
  });

  it("counts after a second prompt was sent, and paying both goes to review", async () => {
    const attemptId = await sendUnanswered();
    await sendPrompt("c2");
    await recordPaymentResult(prisma, failed("c1", { attemptId }));
    expect((await state()).payment).toBe("PENDING"); // the second prompt is still open
    await recordPaymentResult(prisma, paid("c1", { attemptId, receiptNumber: "FIRST" }));
    expect(await state()).toMatchObject({ payment: "SUCCESS", receipt: "FIRST" });
    expect(await recordPaymentResult(prisma, paid("c2", { receiptNumber: "SECOND" }))).toMatchObject({ change: "REVIEW", reason: "Paid more than once" });
  });

  it("the callback address passes our ID on, and ignores one it can't use", async () => {
    const attemptId = randomUUID();
    const send = (path: string, id: string) => request(app).post(`/api/v1/webhooks/daraja${path}`).send({
      Body: { stkCallback: { MerchantRequestID: "m", CheckoutRequestID: id, ResultCode: 1032, ResultDesc: "cancelled" } },
    });
    const sent = [[`/${attemptId}`, "ws1"], ["/nonsense", "ws2"], ["", "ws3"]] as const;
    for (const [path, id] of sent) expect((await send(path, id)).status).toBe(200);
    // The answer goes out before the job is saved.
    await vi.waitFor(async () => {
      const saved = await Promise.all(sent.map(([, id]) => paymentQueue.getJob(id)));
      expect(saved.map((job) => job?.data.attemptId ?? null)).toEqual([attemptId, null, null]);
      expect(saved.every(Boolean)).toBe(true);
    });
  });
});
