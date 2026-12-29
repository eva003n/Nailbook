/** Who hears about a payment. */
import { beforeEach, expect, it, vi } from "vitest";

const { notify, syncReminders, publishEvent } = vi.hoisted(() => ({ notify: vi.fn(), syncReminders: vi.fn(), publishEvent: vi.fn() }));
vi.mock("../lib/prisma.js", () => ({ prisma: {} }));
vi.mock("../lib/events.js", () => ({ publishEvent }));
vi.mock("../notification/service.js", () => ({ notifications: { notify, syncReminders } }));
const { announce } = await import("./record.js");

const base = { paymentId: "p1", bookingId: "b1", change: "PAID" as const };
beforeEach(() => vi.clearAllMocks());

it("a deposit asks staff to approve, and tells the client it arrived", async () => {
  await announce({ ...base, deposit: { approved: false } });
  expect(notify.mock.calls).toEqual([["DEPOSIT_RECEIVED", "b1"]]);
  expect(syncReminders).not.toHaveBeenCalled();
});

it("with automatic approval the client is told it is confirmed, and gets reminders", async () => {
  await announce({ ...base, deposit: { approved: true } });
  expect(notify.mock.calls).toEqual([["BOOKING_CONFIRMED", "b1"]]);
  expect(syncReminders).toHaveBeenCalledWith("b1");
});

it("a full payment is a payment, and a repeated result tells nobody", async () => {
  await announce(base);
  expect(notify.mock.calls).toEqual([["PAYMENT_RECEIVED", "b1"]]);
  vi.clearAllMocks();
  await announce({ ...base, change: "UNCHANGED" });
  expect(notify).not.toHaveBeenCalled();
  expect(publishEvent).not.toHaveBeenCalled();
});
