import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";
import { HttpClientError } from "@nailbook/core";

const { post, addJob, markPromptNotSent, db } = vi.hoisted(() => ({
  post: vi.fn(), addJob: vi.fn(), markPromptNotSent: vi.fn(),
  db: {
    payment: { findUnique: vi.fn(), update: vi.fn() },
    paymentTransaction: { count: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(),
  },
}));
vi.mock("../../lib/index.js", () => {
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: () => log };
  return { log, prisma: db, _config: { DARAJA_SHORTCODE: "000000", DARAJA_CALLBACK_URL: "https://salon.example.com" } };
});
vi.mock("../../lib/mpesa-httpclient.js", () => ({ mpesaHttpClient: { post } }));
vi.mock("../../lib/queues.js", () => ({ paymentQueue: { add: addJob } }));
vi.mock("../daraja.js", () => ({ darajaCredentials: () => ({}) }));
vi.mock("./payment-verify.processor.js", () => ({ markPromptNotSent }));

import { stkPushProcessor, type StkPushJobData } from "./stk-push.processor.js";

const job = (attemptsMade = 0) => ({
  data: { bookingId: "b", paymentId: "p", phoneNumber: "254712345678", amount: 625, accountReference: "WN-1" },
  attemptsMade, opts: { attempts: 3 },
}) as Job<StkPushJobData>;
const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000);
const payment = (booking: object = {}, rest: object = {}) => ({
  status: "PENDING", amountKes: 625, checkoutRequestId: null,
  booking: { status: "PENDING", holdExpiresAt: minutesFromNow(10), ...booking }, ...rest,
});

beforeEach(() => {
  vi.resetAllMocks();
  db.payment.findUnique.mockResolvedValue(payment());
  db.paymentTransaction.count.mockResolvedValue(0);
  db.$transaction.mockImplementation((run: (tx: typeof db) => Promise<void>) => run(db));
  post.mockResolvedValue({ data: { MerchantRequestID: "m", CheckoutRequestID: "c1", ResponseCode: "0", ResponseDescription: "ok" } });
});

describe("sending the M-Pesa prompt", () => {
  it("saves a sent prompt and checks on it later", async () => {
    await stkPushProcessor(job());
    expect(db.payment.update).toHaveBeenCalledWith({ where: { id: "p" }, data: { checkoutRequestId: "c1", phoneNumber: "254712345678" } });
    expect(addJob).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a timeout", new HttpClientError("mpesa", undefined, "timeout", undefined, "ECONNABORTED")],
    ["a dropped connection", new HttpClientError("mpesa", undefined, "reset", undefined, "ECONNRESET")],
    ["a gateway timeout", new HttpClientError("mpesa", 504, "gateway")],
  ])("doesn't send again after %s, even on the last try", async (_, error) => {
    post.mockRejectedValue(error);
    await expect(stkPushProcessor(job(2))).resolves.toBeUndefined();
    expect(markPromptNotSent).not.toHaveBeenCalled();
    expect(db.payment.update).not.toHaveBeenCalled();
  });

  it.each([
    ["sign-in fails", new Error("Could not sign in to M-Pesa")],
    ["it can't connect", new HttpClientError("mpesa", undefined, "dns", undefined, "ENOTFOUND")],
    ["Daraja rejects it", new HttpClientError("mpesa", 400, "bad request")],
  ])("tries again when %s, then marks it failed", async (_, error) => {
    post.mockRejectedValue(error);
    await expect(stkPushProcessor(job(0))).rejects.toBe(error);
    expect(markPromptNotSent).not.toHaveBeenCalled();
    await expect(stkPushProcessor(job(2))).rejects.toBe(error);
    expect(markPromptNotSent).toHaveBeenCalledWith("p", "b", "FAILED");
  });

  it.each([
    ["the booking is cancelled", { status: "CANCELLED", holdExpiresAt: null }],
    ["the time to pay is over", { holdExpiresAt: minutesFromNow(-1) }],
  ])("sends nothing when %s", async (_, booking) => {
    db.payment.findUnique.mockResolvedValue(payment(booking));
    await stkPushProcessor(job());
    expect(post).not.toHaveBeenCalled();
    expect(markPromptNotSent).toHaveBeenCalledWith("p", "b", "EXPIRED");
  });

  it("sends for an approved booking, which has no hold", async () => {
    db.payment.findUnique.mockResolvedValue(payment({ status: "APPROVED", holdExpiresAt: null }));
    await stkPushProcessor(job());
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("doesn't send a second prompt when one already went out", async () => {
    db.payment.findUnique.mockResolvedValue(payment({}, { checkoutRequestId: "c0" }));
    await stkPushProcessor(job());
    expect(post).not.toHaveBeenCalled();
    expect(markPromptNotSent).not.toHaveBeenCalled();
  });
});
