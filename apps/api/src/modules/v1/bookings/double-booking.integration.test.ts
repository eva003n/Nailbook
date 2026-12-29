/**
 * "A technician can never have two overlapping calendar entries, even if two
 * people press book at the same moment." (PRD, FR-DB-01 to 07)
 * These must pass before every release.
 */
import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { addDays, BookingApplicationService, BookingConflictError, fromNairobi, nairobiDate } from "@nailbook/core";
import {
  authHeader, clearAll, createBusinessHours, createCustomer, createService, createTechnician, createTestApp, createUser, TECHNICIAN_ID,
} from "../../../../test/helpers.js";
import { prisma } from "../../../shared/lib/prisma.js";

const SECOND = "00000000-0000-4000-8000-0000000000a2";
const DATE = addDays(nairobiDate(), 3);
const at = (time: string) => fromNairobi(DATE, time);
const core = new BookingApplicationService(prisma);

let customerId: string;
let serviceId: string;

const book = (time: string, technicianId?: string) =>
  core.create({ customerId, serviceIds: [serviceId], appointmentAt: at(time).toISOString(), actorType: "CUSTOMER", technicianId });

/** Plain SQL, skipping every check in the app. */
const sqlEntry = (technicianId: string, from: string, to: string, busyUntil = to, kind = "TIME_OFF", bookingId: string | null = null) =>
  prisma.$executeRaw`
    INSERT INTO calendar_entries (id, technician_id, booking_id, kind, starts_at, ends_at, busy_until, updated_at)
    VALUES (gen_random_uuid(), ${technicianId}, ${bookingId}, ${kind}::"CalendarEntryKind", ${at(from)}, ${at(to)}, ${at(busyUntil)}, now())`;

beforeEach(async () => {
  await clearAll();
  await createUser();
  await createBusinessHours();
  customerId = (await createCustomer()).id;
  serviceId = (await createService()).id; // 60 minutes, plus 15 of clean-up
});

describe("no double bookings", () => {
  it("50 people pressing book together get exactly one booking", async () => {
    const results = await Promise.allSettled(Array.from({ length: 50 }, () => book("10:00")));
    const refused = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(refused).toHaveLength(49);
    for (const r of refused) expect(r.reason).toBeInstanceOf(BookingConflictError);
    expect(await prisma.booking.count()).toBe(1);
    expect(await prisma.calendarEntry.count()).toBe(1);
  });

  it("two technicians can be booked at the same time, and a third client is refused", async () => {
    await createTechnician({ id: SECOND, name: "Njeri", sortOrder: 1 });
    const results = await Promise.allSettled([book("10:00"), book("10:00"), book("10:00")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    const entries = await prisma.calendarEntry.findMany();
    expect(new Set(entries.map((e) => e.technicianId)).size).toBe(2);
  });

  it("'anyone available' picks the technician with the lightest day", async () => {
    await createTechnician({ id: SECOND, name: "Njeri", sortOrder: 1 });
    await book("10:00", TECHNICIAN_ID);
    const id = await book("14:00");
    expect((await prisma.calendarEntry.findFirstOrThrow({ where: { bookingId: id } })).technicianId).toBe(SECOND);
  });

  it("clean-up time counts as busy", async () => {
    await book("10:00"); // busy until 11:15
    await expect(book("11:00")).rejects.toBeInstanceOf(BookingConflictError);
    await expect(book("09:00")).rejects.toBeInstanceOf(BookingConflictError); // its clean-up runs into 10:00
    await expect(book("11:15")).resolves.toBeTruthy();
  });

  it("a break and time off can't be booked over", async () => {
    const id = SECOND;
    await createTechnician({ id, name: "Njeri", breakStart: "13:00", breakEnd: "14:00" });
    await expect(book("13:00", id)).rejects.toBeInstanceOf(BookingConflictError);
    await expect(book("12:00", id)).rejects.toBeInstanceOf(BookingConflictError);
    await sqlEntry(id, "15:00", "17:00");
    await expect(book("16:00", id)).rejects.toBeInstanceOf(BookingConflictError);
    await expect(book("14:00", id)).rejects.toBeInstanceOf(BookingConflictError);
  });

  it("only qualified technicians are booked", async () => {
    await prisma.technicianSkill.deleteMany();
    await expect(book("10:00")).rejects.toBeInstanceOf(BookingConflictError);
  });

  it("a failed reschedule keeps the old time, and a reschedule doesn't clash with itself", async () => {
    const id = await book("10:00");
    await book("14:00");
    const reschedule = (time: string) => core.reschedule({ id, newAppointmentAt: at(time).toISOString(), actorType: "OWNER" });

    await expect(reschedule("14:30")).rejects.toBeInstanceOf(BookingConflictError);
    await expect(book("10:00")).rejects.toBeInstanceOf(BookingConflictError); // still held

    await reschedule("10:30");
    const booking = await prisma.booking.findUniqueOrThrow({ where: { id }, include: { calendarEntries: true } });
    expect(booking.status).toBe("PENDING"); // rescheduling keeps the status
    expect(booking.durationMinutes).toBe(60);
    expect(booking.calendarEntries).toHaveLength(1);
    expect(booking.calendarEntries[0]!.startsAt).toEqual(at("10:30"));
  });

  it("two bookings rescheduled to one free slot: one wins", async () => {
    const [a, b] = [await book("08:00"), await book("10:00")];
    const results = await Promise.allSettled(
      [a, b].map((id) => core.reschedule({ id, newAppointmentAt: at("15:00").toISOString(), actorType: "OWNER" })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("cancelling frees the time at once", async () => {
    const id = await book("10:00");
    await core.cancel({ id, actorType: "CUSTOMER" });
    await expect(book("10:00")).resolves.toBeTruthy();
  });

  it("answers 409 over HTTP and hides the taken time from the offered slots", async () => {
    const app = createTestApp();
    const body = { customerId, serviceIds: [serviceId], appointmentAt: at("10:00").toISOString() };
    const first = await request(app).post("/api/v1/bookings").set(authHeader()).send(body);
    const second = await request(app).post("/api/v1/bookings").set(authHeader()).send(body);
    expect([first.status, second.status]).toEqual([201, 409]);
    expect(second.body.error.code).toBe("BOOKING_SLOT_UNAVAILABLE");

    const slots = await request(app).get(`/api/v1/public/slots/availability?serviceIds=${serviceId}&date=${DATE}`);
    const free = (slots.body.data.slots as Array<{ time: string; available: boolean }>).filter((s) => s.available).map((s) => s.time);
    expect(free).not.toContain("10:00");
    expect(free).not.toContain("11:00");
    expect(free).toContain("11:15");
    expect(free[0]).toBe("08:00"); // opening time in Nairobi, not UTC
    expect(free.at(-1)).toBe("17:45"); // online, clean-up also ends by closing time
  });
});

describe("the database refuses it even without the app", () => {
  it("overlapping entries in plain SQL", async () => {
    await book("10:00");
    await expect(sqlEntry(TECHNICIAN_ID, "10:30", "11:30")).rejects.toThrow(/calendar_entries_no_overlap/);
    await expect(sqlEntry(TECHNICIAN_ID, "11:00", "12:00")).rejects.toThrow(/calendar_entries_no_overlap/); // clean-up
    await expect(sqlEntry(TECHNICIAN_ID, "11:15", "12:00")).resolves.toBe(1);
  });

  it("backwards times that would dodge the rule", async () => {
    await expect(sqlEntry(TECHNICIAN_ID, "12:00", "11:00")).rejects.toThrow(/calendar_entries_times_valid/);
    await expect(sqlEntry(TECHNICIAN_ID, "11:00", "12:00", "11:30")).rejects.toThrow(/calendar_entries_times_valid/);
  });

  it("a booking without calendar time, or whose time is changed on its own", async () => {
    await expect(
      prisma.booking.create({
        data: { reference: "WN-NO-ENTRY", customerId, appointmentAt: at("10:00"), durationMinutes: 60, priceKes: 1500 },
      }),
    ).rejects.toThrow(/no matching/);

    const id = await book("10:00");
    await expect(prisma.$executeRaw`UPDATE bookings SET appointment_at = ${at("12:00")} WHERE id = ${id}`).rejects.toThrow();
    await expect(prisma.$executeRaw`DELETE FROM calendar_entries WHERE booking_id = ${id}`).rejects.toThrow();
    await expect(prisma.$executeRaw`UPDATE calendar_entries SET is_active = false WHERE booking_id = ${id}`).rejects.toThrow();
  });

  it("bringing back a cancelled booking when its time is taken", async () => {
    const id = await book("10:00");
    await core.cancel({ id, actorType: "OWNER" });
    await book("10:00");
    await expect(prisma.$executeRaw`UPDATE bookings SET status = 'APPROVED' WHERE id = ${id}`).rejects.toThrow(/calendar_entries_no_overlap/);
  });

  it("still has every rule installed", async () => {
    const constraints = await prisma.$queryRaw<Array<{ conname: string }>>`
      SELECT conname FROM pg_constraint WHERE conrelid = 'calendar_entries'::regclass`;
    const triggers = await prisma.$queryRaw<Array<{ tgname: string }>>`
      SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgenabled <> 'D'`;
    expect(constraints.map((c) => c.conname)).toEqual(
      expect.arrayContaining(["calendar_entries_no_overlap", "calendar_entries_times_valid", "calendar_entries_booking_required"]),
    );
    expect(triggers.map((t) => t.tgname)).toEqual(
      expect.arrayContaining(["calendar_entries_break", "bookings_sync_calendar", "bookings_require_calendar_entry", "calendar_entries_keep_booking"]),
    );
  });
});
