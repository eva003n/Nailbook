/** Who is told, and how. The API integration tests cover the same rules with a real database. */
import type { Queue } from "bullmq";
import type { Logger } from "pino";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "../lib/prisma.js";
import { NotificationService } from "./NotificationService.js";

const appointmentAt = new Date("2027-01-14T11:00:00.000Z");
const db = {
  booking: { findUnique: vi.fn() },
  user: { findMany: vi.fn() },
  technician: { findUnique: vi.fn() },
  notification: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() },
};
const add = vi.fn();
const error = vi.fn();
const publishEvent = vi.fn();
const service = new NotificationService({
  prisma: db as unknown as Database, notificationQueue: { add } as unknown as Queue,
  log: { error } as unknown as Logger, salonName: "Nailbook", webUrl: "https://nailbook.co.ke/", publishEvent,
});

const booking = (email: string | null) => ({
  id: "b1", reference: "NB-1", status: "APPROVED", customerId: "c1", appointmentAt, priceKes: 1500, payments: [],
  customer: { name: "Jane", email }, services: [{ serviceName: "Gel", technicianId: "t2", technician: { name: "Njeri" } }],
});
const queued = () => db.notification.upsert.mock.calls.map(([{ create }]) => create);
const sent = () => queued().map((n) => [n.channel, n.recipientId]);
const movedFrom = { technicianId: "t1", appointmentAt };

beforeEach(() => {
  vi.resetAllMocks();
  db.booking.findUnique.mockResolvedValue(booking(null));
  db.user.findMany.mockResolvedValue([{ id: "owner", role: "OWNER" }, { id: "u2", role: "STAFF" }]);
  db.technician.findUnique.mockResolvedValue({ user: { id: "u1", role: "STAFF", isActive: true } });
  db.notification.findUnique.mockResolvedValue(null);
  db.notification.upsert.mockResolvedValue({ id: "n1" });
});

describe("notify", () => {
  it("sends the client an SMS and staff a push", async () => {
    await service.notify("BOOKING_CONFIRMED", "b1");
    expect(sent()).toEqual([["SMS", "c1"], ["PUSH", "owner"], ["PUSH", "u2"]]);
    expect(queued()[0].metadata).toEqual({ appointmentAt: appointmentAt.toISOString() });
    expect(error).not.toHaveBeenCalled();
  });

  it("adds an email when there is an address", async () => {
    db.booking.findUnique.mockResolvedValue(booking("jane@example.com"));
    await service.notify("BOOKING_CANCELLED", "b1");
    expect(sent().slice(0, 2)).toEqual([["SMS", "c1"], ["EMAIL", "c1"]]);
  });

  it("doesn't text about a new request or a payment", async () => {
    await service.notify("BOOKING_CREATED", "b1");
    await service.notify("PAYMENT_RECEIVED", "b1");
    expect(sent().every(([channel]) => channel === "PUSH")).toBe(true);
  });

  it("tells open screens once, after every alert is saved, without any details", async () => {
    await service.notify("BOOKING_CREATED", "b1");
    expect(publishEvent.mock.calls).toEqual([["notification.new", {}]]);
    expect(publishEvent.mock.invocationCallOrder[0]).toBeGreaterThan(db.notification.upsert.mock.invocationCallOrder.at(-1)!);
  });

  it("doesn't tell open screens when no staff are alerted", async () => {
    db.user.findMany.mockResolvedValue([]);
    await service.notify("BOOKING_CONFIRMED", "b1");
    expect(publishEvent).not.toHaveBeenCalled();
  });

  it("doesn't queue a message twice", async () => {
    db.notification.findUnique.mockResolvedValue({ status: "SENT" });
    await service.notify("BOOKING_CONFIRMED", "b1");
    expect(add).not.toHaveBeenCalled();
  });

  const earlier = new Date(appointmentAt.getTime() - 60 * 60 * 1000);
  it.each([
    ["only the technician changed", movedFrom, "your technician is now Njeri"],
    ["only the time changed", { technicianId: "t2", appointmentAt: earlier }, "your booking is rescheduled to"],
    ["both changed", { technicianId: "t1", appointmentAt: earlier }, "your booking is rescheduled to"],
  ])("tells the client the right thing when %s", async (_name, from, text) => {
    await service.notify("BOOKING_RESCHEDULED", "b1", { movedFrom: from });
    expect(queued()[0]).toMatchObject({ channel: "SMS", payload: { text: expect.stringContaining(text) } });
  });

  it("tells the technician who lost a reassigned booking", async () => {
    await service.notify("BOOKING_RESCHEDULED", "b1", { movedFrom });
    expect(queued().at(-1)).toMatchObject({ channel: "PUSH", recipientId: "u1", payload: { subject: "Booking moved to someone else" } });
  });

  it.each([
    ["the technician stayed the same", { movedFrom: { ...movedFrom, technicianId: "t2" } }],
    ["they gave it away themselves", { movedFrom, exceptUserId: "u1" }],
  ])("sends no extra alert when %s", async (_name, options) => {
    await service.notify("BOOKING_RESCHEDULED", "b1", options);
    expect(sent().map(([, id]) => id)).not.toContain("u1");
  });
});
