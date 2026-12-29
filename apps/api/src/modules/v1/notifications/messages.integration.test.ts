/** Right message, right channel, right time, no duplicates. */
import { beforeEach, describe, expect, it } from "vitest";
import { addDays, fromNairobi, nairobiDate } from "@nailbook/core";
import { clearAll, createBooking, createBusinessHours, createCustomer, createService, createTechnician, createUser, TECHNICIAN_ID } from "../../../../test/helpers.js";
import { bookingsService } from "../bookings/bookings.service.js";
import { prisma } from "../../../shared/lib/prisma.js";

const OWNER = "00000000-0000-4000-8000-000000000001";
const DATE = addDays(nairobiDate(), 4);
const reminders = () =>
  prisma.notification.findMany({ where: { type: "APPOINTMENT_REMINDER" }, orderBy: [{ status: "asc" }, { scheduledAt: "asc" }] });
const active = async () => (await reminders()).filter((r) => r.status === "SCHEDULED");

async function bookingAt(time: string, email?: string) {
  const customer = await createCustomer();
  if (email) await prisma.customer.update({ where: { id: customer.id }, data: { email } });
  await createService();
  return createBooking({ appointmentAt: fromNairobi(DATE, time) });
}

beforeEach(async () => {
  await clearAll();
  await createUser();
  await createBusinessHours();
});

describe("messages about a booking", () => {
  it("approving plans SMS reminders 24 hours and 1 hour before, once", async () => {
    const booking = await bookingAt("14:00");
    expect(await reminders()).toHaveLength(0);
    await bookingsService.approve(booking.id, { type: "OWNER", id: OWNER });
    const planned = await active();
    expect(planned.map((r) => [r.channel, r.scheduledAt!.toISOString()])).toEqual([
      ["SMS", fromNairobi(addDays(DATE, -1), "14:00").toISOString()],
      ["SMS", fromNairobi(DATE, "13:00").toISOString()],
    ]);
    const { text } = planned[0]!.payload as { text: string };
    expect(text).toContain("2:00 PM");
    expect(text.length).toBeLessThanOrEqual(160);
  });

  it("a very early appointment gets only the 24-hour reminder", async () => {
    await prisma.businessHours.updateMany({ data: { openTime: "07:00" } });
    const booking = await bookingAt("07:30");
    await bookingsService.approve(booking.id, { type: "OWNER", id: OWNER });
    expect((await active()).map((r) => r.scheduledAt)).toEqual([fromNairobi(addDays(DATE, -1), "07:30")]);
  });

  it("rescheduling replaces the reminders and cancelling removes them", async () => {
    const booking = await bookingAt("14:00");
    await bookingsService.approve(booking.id, { type: "OWNER", id: OWNER });
    await bookingsService.reschedule(booking.id, { appointmentAt: fromNairobi(DATE, "16:00").toISOString() }, { type: "OWNER", id: OWNER });
    expect((await active()).map((r) => r.scheduledAt)).toEqual([fromNairobi(addDays(DATE, -1), "16:00"), fromNairobi(DATE, "15:00")]);

    // Back to the first time: the same reminders are planned again.
    await bookingsService.reschedule(booking.id, { appointmentAt: fromNairobi(DATE, "14:00").toISOString() }, { type: "OWNER", id: OWNER });
    expect(await active()).toHaveLength(2);

    await bookingsService.cancel(booking.id, { type: "OWNER", id: OWNER }, "Closed that day");
    expect(await active()).toHaveLength(0);
  });

  it("a client without an email gets one SMS each for approved, rescheduled and cancelled", async () => {
    const booking = await bookingAt("14:00");
    await bookingsService.approve(booking.id, { type: "OWNER", id: OWNER });
    await bookingsService.reschedule(booking.id, { appointmentAt: fromNairobi(DATE, "16:00").toISOString() }, { type: "OWNER", id: OWNER });
    await bookingsService.cancel(booking.id, { type: "OWNER", id: OWNER }, "Private reason");
    const sent = await prisma.notification.findMany({
      where: { recipientType: "CLIENT", type: { not: "APPOINTMENT_REMINDER" } }, orderBy: { createdAt: "asc" },
    });
    expect(sent.map((n) => [n.type, n.channel])).toEqual([
      ["BOOKING_CONFIRMED", "SMS"], ["BOOKING_RESCHEDULED", "SMS"], ["BOOKING_CANCELLED", "SMS"],
    ]);
    expect(JSON.stringify(sent.map((n) => n.payload))).not.toContain("Private reason");
  });

  it("a technician is told when their booking goes to someone else", async () => {
    const booking = await bookingAt("14:00");
    const users = ["00000000-0000-4000-8000-0000000000b1", "00000000-0000-4000-8000-0000000000b2"] as const;
    const other = await createTechnician({ id: "00000000-0000-4000-8000-0000000000a2", name: "Njeri" });
    await createUser({ id: users[0], email: "a@test.com", role: "STAFF" });
    await createUser({ id: users[1], email: "b@test.com", role: "STAFF" });
    await prisma.technician.update({ where: { id: TECHNICIAN_ID }, data: { userId: users[0] } });
    await prisma.technician.update({ where: { id: other.id }, data: { userId: users[1] } });

    await bookingsService.reschedule(
      booking.id, { appointmentAt: fromNairobi(DATE, "16:00").toISOString(), technicianId: other.id }, { type: "OWNER", id: OWNER },
    );
    const alerts = await prisma.notification.findMany({ where: { channel: "PUSH" }, orderBy: { recipientId: "asc" } });
    expect(alerts.map((a) => [a.recipientId, (a.payload as { subject: string }).subject])).toEqual([
      [users[0], "Booking moved to someone else"], [users[1], "Booking rescheduled"],
    ]);
  });

  it("a new technician at the same time isn't called rescheduled", async () => {
    const booking = await bookingAt("14:00");
    const other = await createTechnician({ id: "00000000-0000-4000-8000-0000000000a2", name: "Njeri" });
    await bookingsService.reschedule(
      booking.id, { appointmentAt: fromNairobi(DATE, "14:00").toISOString(), technicianId: other.id }, { type: "OWNER", id: OWNER },
    );
    const sms = await prisma.notification.findFirstOrThrow({ where: { type: "BOOKING_RESCHEDULED", channel: "SMS" } });
    expect((sms.payload as { text: string }).text).toContain("your technician is now Njeri");
  });

  it("an email is added only when there is an address", async () => {
    const booking = await bookingAt("14:00", "jane@example.com");
    await bookingsService.approve(booking.id, { type: "OWNER", id: OWNER });
    const emails = await prisma.notification.findMany({ where: { channel: "EMAIL" } });
    expect(emails.map((e) => e.type)).toEqual(["BOOKING_CONFIRMED"]);
    const content = emails[0]!.payload as { subject: string; html: string };
    expect(content.subject).toContain("confirmed");
    expect(content.html).toContain(booking.reference);

    await prisma.customer.updateMany({ data: { email: null } });
    await bookingsService.cancel(booking.id, { type: "OWNER", id: OWNER });
    expect(await prisma.notification.count({ where: { channel: "EMAIL" } })).toBe(1);
  });

  it("the owner gets a push alert for a website booking", async () => {
    await createCustomer();
    const service = await createService();
    await bookingsService.create({
      customerId: "00000000-0000-4000-8000-000000000002", serviceIds: [service.id],
      appointmentAt: fromNairobi(DATE, "10:00").toISOString(), actor: { type: "CUSTOMER" },
    });
    const alerts = await prisma.notification.findMany({ where: { channel: "PUSH" } });
    expect(alerts.map((a) => [a.type, a.recipientId])).toEqual([["BOOKING_CREATED", OWNER]]);
  });
});
