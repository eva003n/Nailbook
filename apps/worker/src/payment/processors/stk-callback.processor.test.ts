import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const { query, record, notify, publish } = vi.hoisted(() => ({
  query: vi.fn(), record: vi.fn(), notify: vi.fn(), publish: vi.fn(),
}));
vi.mock("../../lib/index.js", () => {
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: () => log };
  return { log };
});
vi.mock("../../lib/prisma.js", () => ({ prisma: {} }));
vi.mock("../../lib/events.js", () => ({ publishEvent: publish }));
vi.mock("../../notification/service.js", () => ({ notifications: { notify } }));
vi.mock("../daraja.js", async (original) => ({ parseDarajaDate: (await original<typeof import("../daraja.js")>()).parseDarajaDate, queryPrompt: query }));
vi.mock("../../lib/mpesa-httpclient.js", () => ({ mpesaHttpClient: {} }));
vi.mock("@nailbook/core", async (original) => ({ ...(await original<object>()), recordPaymentResult: record }));

import { processStkCallback, type StkCallbackJobData } from "./stk-callback.processor.js";

const callback = (resultCode: number, items?: object[]) => ({
  data: {
    checkoutRequestId: "c1", resultCode,
    rawCallback: { Body: { stkCallback: {
      MerchantRequestID: "m", CheckoutRequestID: "c1", ResultCode: resultCode, ResultDesc: "x",
      ...(items ? { CallbackMetadata: { Item: items } } : {}),
    } } },
  },
}) as Job<StkCallbackJobData>;
const details = [
  { Name: "Amount", Value: 1500 }, { Name: "MpesaReceiptNumber", Value: "NLJ7RT61SV" },
  { Name: "TransactionDate", Value: 20270114140500 }, { Name: "PhoneNumber", Value: 254712345678 },
];

beforeEach(() => {
  vi.resetAllMocks();
  query.mockResolvedValue({ resultCode: 0, resultDesc: "ok" });
  record.mockResolvedValue({ paymentId: "p", bookingId: "b", change: "PAID" });
});

describe("M-Pesa callbacks", () => {
  it("records a payment after Daraja confirms it, and tells people", async () => {
    await processStkCallback(callback(0, details));
    expect(record.mock.calls[0]![1]).toMatchObject({
      outcome: "SUCCESS", amountKes: 1500, receiptNumber: "NLJ7RT61SV", paidAt: new Date("2027-01-14T11:05:00.000Z"),
    });
    expect(notify).toHaveBeenCalledWith("PAYMENT_RECEIVED", "b");
    expect(publish).toHaveBeenCalled();
  });

  it("passes on our own ID for the prompt, paid or not", async () => {
    const withId = (code: number, items?: object[]) => {
      const { data } = callback(code, items);
      return { data: { ...data, attemptId: "a1" } } as Job<StkCallbackJobData>;
    };
    await processStkCallback(withId(0, details));
    await processStkCallback(withId(1032));
    expect(record.mock.calls.map((call) => (call[1] as { attemptId?: string }).attemptId)).toEqual(["a1", "a1"]);
  });

  it("doesn't believe a 'paid' callback that Daraja contradicts", async () => {
    query.mockResolvedValue({ resultCode: 1032, resultDesc: "cancelled" });
    await processStkCallback(callback(0, details));
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0]![1]).toMatchObject({ outcome: "CANCELLED" });
  });

  it("tries again when Daraja can't answer, instead of guessing", async () => {
    query.mockRejectedValue(new Error("down"));
    await expect(processStkCallback(callback(0, details))).rejects.toThrow("down");
    expect(record).not.toHaveBeenCalled();
  });

  it("still records a payment whose details can't be read", async () => {
    await processStkCallback(callback(0));
    expect(record.mock.calls[0]![1]).toMatchObject({ outcome: "SUCCESS" });
  });

  it("alerts the owner when a payment needs review", async () => {
    record.mockResolvedValue({ paymentId: "p", bookingId: "b", change: "REVIEW", reason: "Paid more than once" });
    await processStkCallback(callback(0, details));
    expect(notify).toHaveBeenCalledWith("PAYMENT_REVIEW", "b", expect.objectContaining({ reason: "Paid more than once" }));
  });

  it("records a refusal without asking Daraja, and sends no message", async () => {
    record.mockResolvedValue({ paymentId: "p", bookingId: "b", change: "UPDATED" });
    await processStkCallback(callback(1032));
    expect(query).not.toHaveBeenCalled();
    expect(record.mock.calls[0]![1]).toMatchObject({ outcome: "CANCELLED", resultDesc: "Customer cancelled the STK prompt" });
    expect(notify).not.toHaveBeenCalled();
  });
});
