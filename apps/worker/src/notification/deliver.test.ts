import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, post, push, settings } = vi.hoisted(() => ({
  db: {
    notification: { findUnique: vi.fn(), update: vi.fn() },
    customer: { findUnique: vi.fn() },
    pushSubscription: { findMany: vi.fn(), update: vi.fn() },
  },
  post: vi.fn(),
  push: vi.fn(),
  settings: {
    AT_USERNAME: "sandbox", AT_API_KEY: "key", AT_SENDER_ID: "SALON", RESEND_API_KEY: "key", EMAIL_FROM: "Salon <a@b.co>",
    VAPID_SUBJECT: "mailto:a@b.co", VAPID_PUBLIC_KEY: "p", VAPID_PRIVATE_KEY: "s",
  },
}));
vi.mock("../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../lib/config.js", () => ({ _config: settings }));
vi.mock("../lib/logger.js", () => {
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: () => log };
  return { log };
});
vi.mock("axios", () => ({
  default: { post, isAxiosError: (e: { isAxios?: boolean }) => e.isAxios === true },
}));
vi.mock("web-push", () => {
  class WebPushError extends Error {
    constructor(readonly statusCode: number) { super("push"); }
  }
  return { default: { sendNotification: push }, WebPushError };
});

import { WebPushError } from "web-push";
import { deliver } from "./deliver.js";

const appointmentAt = new Date(Date.now() + 3_600_000);
const row = (over: object = {}) => ({
  id: "n1", status: "SCHEDULED", type: "APPOINTMENT_REMINDER", channel: "SMS", recipientId: "c1", bookingId: "b1",
  payload: { text: "Salon: reminder", subject: "Subject", html: "<p>Hi</p>" },
  metadata: { appointmentAt: appointmentAt.toISOString() },
  booking: { status: "APPROVED", appointmentAt, deletedAt: null },
  ...over,
});
const axiosError = (over: object) => Object.assign(new Error("http"), { isAxios: true, ...over });
const saved = () => db.notification.update.mock.calls.at(-1)?.[0].data;

beforeEach(() => {
  vi.resetAllMocks();
  Object.assign(settings, { AT_API_KEY: "key", RESEND_API_KEY: "key", VAPID_PUBLIC_KEY: "p" });
  db.notification.findUnique.mockResolvedValue(row());
  db.customer.findUnique.mockResolvedValue({ phone: "254712345678", email: "jane@example.com", deletedAt: null });
  post.mockResolvedValue({ data: { SMSMessageData: { Recipients: [{ statusCode: 101, status: "Success", messageId: "AT1" }] } } });
});

describe("SMS reminders", () => {
  it("sends to the client's number and is marked sent only when accepted", async () => {
    await deliver("n1", false);
    const [url, body] = post.mock.calls[0]!;
    expect(url).toBe("https://api.sandbox.africastalking.com/version1/messaging");
    expect(Object.fromEntries(body)).toMatchObject({ to: "+254712345678", message: "Salon: reminder", from: "SALON" });
    expect(saved()).toMatchObject({ status: "SENT", metadata: { providerId: "AT1" } });
  });

  it("without a provider it is marked failed, never sent", async () => {
    settings.AT_API_KEY = "";
    await deliver("n1", false);
    expect(post).not.toHaveBeenCalled();
    expect(saved()).toMatchObject({ status: "FAILED", lastError: "SMS is not set up, so this was not sent" });
  });

  it("a rejected number is a failure, even though the request succeeded", async () => {
    post.mockResolvedValue({ data: { SMSMessageData: { Recipients: [{ statusCode: 403, status: "InvalidPhoneNumber" }] } } });
    await deliver("n1", false);
    expect(saved()).toMatchObject({ status: "FAILED", lastError: "SMS rejected: InvalidPhoneNumber" });
  });

  it("is retried when the provider is down, and fails after the last try", async () => {
    post.mockRejectedValue(axiosError({ response: { status: 503 } }));
    await expect(deliver("n1", false)).rejects.toThrow("503");
    expect(saved()).not.toHaveProperty("status");
    await expect(deliver("n1", true)).rejects.toThrow("503");
    expect(saved()).toMatchObject({ status: "FAILED" });
  });

  it("isn't retried when it may already have been sent", async () => {
    post.mockRejectedValue(axiosError({ code: "ECONNABORTED" }));
    await deliver("n1", false);
    expect(saved().status).toBe("FAILED");
  });

  it.each([
    ["cancelled", { status: "CANCELLED", appointmentAt, deletedAt: null }],
    ["rescheduled", { status: "APPROVED", appointmentAt: new Date(appointmentAt.getTime() + 60_000), deletedAt: null }],
    ["deleted", { status: "APPROVED", appointmentAt, deletedAt: new Date() }],
  ])("isn't sent for a booking that was %s", async (_name, booking) => {
    db.notification.findUnique.mockResolvedValue(row({ booking }));
    await deliver("n1", false);
    expect(post).not.toHaveBeenCalled();
    expect(saved()).toEqual({ status: "CANCELLED" });
  });

  it("never sends the same message twice", async () => {
    db.notification.findUnique.mockResolvedValue(row({ status: "SENT" }));
    await deliver("n1", false);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("SMS about approvals, reschedules and cancellations", () => {
  const sms = (type: string, booking: object = {}) =>
    db.notification.findUnique.mockResolvedValue(row({ type, booking: { status: "APPROVED", appointmentAt, deletedAt: null, ...booking } }));

  it.each([
    ["BOOKING_CONFIRMED", {}],
    ["BOOKING_RESCHEDULED", { status: "PENDING" }],
    ["BOOKING_CANCELLED", { status: "CANCELLED" }],
  ])("%s is sent while it is still true", async (type, booking) => {
    sms(type, booking);
    await deliver("n1", false);
    expect(post).toHaveBeenCalledTimes(1);
    expect(saved().status).toBe("SENT");
  });

  it.each([
    ["BOOKING_CONFIRMED", { status: "CANCELLED" }],
    ["BOOKING_CONFIRMED", { appointmentAt: new Date(appointmentAt.getTime() + 60_000) }],
    ["BOOKING_RESCHEDULED", { status: "CANCELLED" }],
  ])("%s isn't sent once the booking has changed", async (type, booking) => {
    sms(type, booking);
    await deliver("n1", false);
    expect(post).not.toHaveBeenCalled();
    expect(saved()).toEqual({ status: "CANCELLED" });
  });
});

describe("email", () => {
  it("sends the written message with a key that stops duplicates", async () => {
    db.notification.findUnique.mockResolvedValue(row({ type: "BOOKING_CONFIRMED", channel: "EMAIL" }));
    await deliver("n1", false);
    const [url, body, options] = post.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(body).toMatchObject({ to: ["jane@example.com"], subject: "Subject", html: "<p>Hi</p>", from: "Salon <a@b.co>" });
    expect(options.headers["Idempotency-Key"]).toBe("n1");
    expect(saved().status).toBe("SENT");
  });
});

describe("push", () => {
  const device = (id: string) => ({ id, endpoint: `https://push.example/${id}`, p256dh: "k", auth: "a" });
  beforeEach(() => db.notification.findUnique.mockResolvedValue(row({ type: "BOOKING_CREATED", channel: "PUSH" })));

  it("reaches every device and drops ones that unsubscribed", async () => {
    db.pushSubscription.findMany.mockResolvedValue([device("a"), device("b")]);
    push.mockResolvedValueOnce({}).mockRejectedValueOnce(new (WebPushError as never as new (s: number) => Error)(410));
    await deliver("n1", false);
    expect(JSON.parse(push.mock.calls[0]![1])).toMatchObject({ title: "Subject", data: { url: "/admin/bookings/b1" } });
    expect(db.pushSubscription.update).toHaveBeenCalledWith({ where: { id: "b" }, data: { isActive: false } });
    expect(saved().status).toBe("SENT");
  });

  it("isn't retried when no device has alerts on", async () => {
    db.pushSubscription.findMany.mockResolvedValue([]);
    await deliver("n1", false);
    expect(saved()).toMatchObject({ status: "FAILED", lastError: "No device has notifications turned on" });
  });
});

describe("a waiting walk-in's turn", () => {
  const turn = (walkIn: object) => row({
    type: "WALK_IN_TURN", bookingId: null, booking: null, walkInId: "w1", recipientId: "w1", metadata: null, walkIn: { status: "CALLED", phone: "254711000111", ...walkIn },
  });
  it("texts the number on the waiting list, without a client record", async () => {
    db.notification.findUnique.mockResolvedValue(turn({}));
    await deliver("n1", false);
    expect(Object.fromEntries(post.mock.calls[0]![1])).toMatchObject({ to: "+254711000111" });
    expect(db.customer.findUnique).not.toHaveBeenCalled();
    expect(saved()).toMatchObject({ status: "SENT" });
  });
  it.each(["STARTED", "LEFT", "WAITING"])("isn't sent once they are %s", async (status) => {
    db.notification.findUnique.mockResolvedValue(turn({ status }));
    await deliver("n1", false);
    expect(post).not.toHaveBeenCalled();
    expect(saved()).toMatchObject({ status: "CANCELLED" });
  });
});
