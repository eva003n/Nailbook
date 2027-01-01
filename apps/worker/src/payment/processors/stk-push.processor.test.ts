import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";
import { HttpClientError } from "@nailbook/core";

const { post, addJob, markPromptNotSent, db } = vi.hoisted(() => ({
  post: vi.fn(), addJob: vi.fn(), markPromptNotSent: vi.fn(),
  db: {
    payment: { findUnique: vi.fn(), update: vi.fn() },
    paymentTransaction: { count: vi.fn(), create: vi.fn(), update: vi.fn() },
    $transaction: vi.fn(),
  },
}));
vi.mock("../../lib/index.js", () => {
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: () => log };
  return { log, prisma: db, _config: { DARAJA_SHORTCODE: "000000" } };
});
vi.mock("../../lib/mpesa-httpclient.js", () => ({ mpesaHttpClient: { post } }));
vi.mock("../../lib/queues.js", () => ({ paymentQueue: { add: addJob } }));
vi.mock("../daraja.js", () => ({ darajaCredentials: () => ({}), callbackUrlFor: (id: string) => `https://salon.example.com/${id}` }));
vi.mock("./payment-verify.processor.js", () => ({ markPromptNotSent }));

import { log } from "../../lib/index.js";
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
  db.paymentTransaction.create.mockResolvedValue({ id: "a1" });
  post.mockResolvedValue({ data: { MerchantRequestID: "m", CheckoutRequestID: "c1", ResponseCode: "0" } });
});

describe("sending the M-Pesa prompt", () => {
  it("saves a sent prompt and checks on it later", async () => {
    await stkPushProcessor(job());
    expect(db.payment.update).toHaveBeenCalledWith({ where: { id: "p" }, data: { checkoutRequestId: "c1", phoneNumber: "254712345678" } });
    expect(db.paymentTransaction.update).toHaveBeenCalledWith({ where: { id: "a1" }, data: expect.objectContaining({ checkoutRequestId: "c1" }) });
    expect(addJob).toHaveBeenCalledTimes(1);
    expect(addJob.mock.calls[0]![1]).toMatchObject({ checkoutRequestId: "c1", attemptId: "a1" });
  });

  it("saves the attempt before sending, and puts its ID in the callback address", async () => {
    await stkPushProcessor(job());
    expect(db.paymentTransaction.create.mock.invocationCallOrder[0]).toBeLessThan(post.mock.invocationCallOrder[0]!);
    expect(post.mock.calls[0]![1]).toMatchObject({ CallBackURL: "https://salon.example.com/a1" });
  });

  it("tries to save again, but never sends again, when the ID can't be saved", async () => {
    vi.useFakeTimers();
    try {
      db.$transaction.mockRejectedValue(new Error("database down"));
      const done = stkPushProcessor(job());
      await vi.runAllTimersAsync();
      await expect(done).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
    expect(db.$transaction).toHaveBeenCalledTimes(3);
    expect(post).toHaveBeenCalledTimes(1);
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
    expect(db.paymentTransaction.create).toHaveBeenCalledTimes(1); // kept, so a late result can find it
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

  it("logs why M-Pesa refused the prompt, without the client's number", async () => {
    post.mockRejectedValue(new HttpClientError("mpesa", 500, "failed", { errorCode: "500.001.1001", errorMessage: "Wrong credentials for 254712345678" }));
    await expect(stkPushProcessor(job())).rejects.toThrow();
    const logged = vi.mocked(log.error).mock.calls;
    expect(logged[0]![0]).toMatchObject({ event: "stk_push.failed", refusal: { code: "500.001.1001", reason: expect.stringContaining("don't match") } });
    expect(JSON.stringify(logged)).not.toContain("254712345678");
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
