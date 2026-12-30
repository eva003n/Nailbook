/** Walk-ins (PRD, FR-WK-01 to 14), against a real database. The queue maths has its own tests in core. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { addDays, BookingApplicationService, fromNairobi, nairobiDate, WalkInService } from "@nailbook/core";
import {
  authHeader, clearAll, createBooking, createBusinessHours, createCustomer, createService, createTechnician, createTestApp, createUser,
  linkStaffLogin, TECHNICIAN_ID as AISHA,
} from "../../../../test/helpers.js";
import { prisma } from "../../../shared/lib/prisma.js";

const NJERI = "00000000-0000-4000-8000-0000000000a2";
const DATE = nairobiDate();
const at = (time: string) => fromNairobi(DATE, time);
const core = new WalkInService(prisma);
const app = createTestApp();
let serviceId: string;

type Role = "OWNER" | "STAFF" | "RECEPTIONIST";
const post = (path: string, body: object = {}, role: Role = "OWNER") =>
  request(app).post(`/api/v1/walk-ins${path}`).set(authHeader(role)).send(body);
const list = async (role: Role = "OWNER") => (await request(app).get("/api/v1/walk-ins").set(authHeader(role))).body.data;
const add = async (name: string, extra: object = {}) =>
  (await post("", { serviceIds: [serviceId], name, ...extra }).expect(201)).body.data.id as string;
/** Something in the calendar, so the technician isn't free then. */
const block = (technicianId: string, from: string, to: string) =>
  prisma.calendarEntry.create({ data: { technicianId, kind: "TIME_OFF", startsAt: at(from), endsAt: at(to), busyUntil: at(to) } });
const setTime = (time: string) => vi.setSystemTime(at(time));

beforeEach(async () => {
  // Only the clock is changed, so the day never runs out while the tests run.
  vi.useFakeTimers({ toFake: ["Date"] });
  setTime("14:00");
  await clearAll();
  await createUser();
  await createBusinessHours();
  await createCustomer();
  serviceId = (await createService()).id; // 60 minutes, plus 15 of clean-up
});
afterEach(() => { vi.useRealTimers(); });

const addNjeri = async () => {
  await createTechnician({ id: NJERI, name: "Njeri", sortOrder: 1 });
};

describe("starting a walk-in", () => {
  it("creates a confirmed booking with no client, no deposit and the full price to pay", async () => {
    const res = await post("/start", { serviceIds: [serviceId], name: "Faith" }).expect(201);
    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: res.body.data.bookingId }, include: { calendarEntries: true, payments: true, walkIn: true, statusHistory: true },
    });
    expect(booking).toMatchObject({ customerId: null, source: "WALK_IN", status: "APPROVED", depositKes: 0, appointmentAt: at("14:00"), arrivedAt: at("14:00") });
    expect(booking.calendarEntries).toMatchObject([{ kind: "WALK_IN", technicianId: AISHA, endsAt: at("15:00"), busyUntil: at("15:15") }]);
    expect(booking.payments).toMatchObject([{ kind: "FULL", amountKes: 1500, status: "PENDING" }]);
    expect(booking.walkIn).toMatchObject({ status: "STARTED", chosenId: AISHA, suggestedId: AISHA, choiceWhy: null });
    expect(booking.statusHistory).toHaveLength(1);
    const shown = await request(app).get(`/api/v1/bookings/${booking.id}`).set(authHeader()).expect(200);
    expect(shown.body.data.customer).toEqual({ id: null, name: "Faith", phone: null, email: null });
  });

  it("refuses a visit that would run into a booking", async () => {
    await createBooking({ appointmentAt: at("15:00"), status: "APPROVED" });
    const res = await post("/start", { serviceIds: [serviceId], technicianId: AISHA }).expect(409);
    expect(res.body.error.code).toBe("CANNOT_START");
    expect(await prisma.booking.count()).toBe(1);
    expect(await prisma.walkIn.count()).toBe(0);
  });

  it("two staff starting clients with one technician at once: exactly one succeeds", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => post("/start", { serviceIds: [serviceId], name: `W${i}` })));
    expect(results.map((r) => r.status).sort()).toEqual([201, ...Array<number>(7).fill(409)]);
    expect(await prisma.booking.count()).toBe(1);
    expect(await prisma.walkIn.count({ where: { status: "STARTED" } })).toBe(1);
  });

  it("a booking and a walk-in racing for the same time never both get it", async () => {
    const book = new BookingApplicationService(prisma).create({
      customerId: "00000000-0000-4000-8000-000000000002", serviceIds: [serviceId], appointmentAt: at("14:15").toISOString(), actorType: "STAFF",
    });
    await Promise.allSettled([book, core.startNew({ serviceIds: [serviceId] }, {}, { type: "OWNER", id: "00000000-0000-4000-8000-000000000001" })]);
    expect(await prisma.booking.count()).toBe(1);
  });

  it("someone waiting can only be started once", async () => {
    await addNjeri();
    const id = await add("Peris");
    const results = await Promise.all([post(`/${id}/start`), post(`/${id}/start`, { technicianId: NJERI, why: "OTHER" })]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await prisma.booking.count()).toBe(1);
  });

  it("asks why when staff choose someone else, and keeps the answer", async () => {
    await addNjeri();
    const choice = { serviceIds: [serviceId], technicianId: NJERI };
    expect((await post("/start", choice).expect(422)).body.error.code).toBe("WHY_MISSING");
    await post("/start", { ...choice, why: "ASKED_FOR" }).expect(201);
    expect(await prisma.walkIn.findFirstOrThrow()).toMatchObject({ suggestedId: AISHA, chosenId: NJERI, choiceWhy: "ASKED_FOR" });
  });

  it("refuses to jump the queue", async () => {
    await add("Peris");
    const res = await post("/start", { serviceIds: [serviceId], technicianId: AISHA, why: "OTHER" }).expect(409);
    expect(res.body.error).toMatchObject({ code: "SOMEONE_AHEAD", message: "Peris came first and would wait longer" });
  });
});

describe("waiting", () => {
  it("doesn't hold any time: a booking can still take it, and the wait gets longer", async () => {
    await block(AISHA, "13:00", "14:30");
    await add("Halima");
    expect(await prisma.calendarEntry.count({ where: { kind: { not: "TIME_OFF" } } })).toBe(0);
    expect((await list()).waiting[0].turn).toMatchObject({ start: at("14:30").toISOString(), isNow: false });
    await createBooking({ appointmentAt: at("14:30"), status: "APPROVED" });
    expect((await list()).waiting[0].turn.start).toBe(at("15:30").toISOString());
  });

  it("says whose turn it is, and since when", async () => {
    await block(AISHA, "13:00", "14:30");
    const id = await add("Peris");
    expect((await prisma.walkIn.findUniqueOrThrow({ where: { id } })).status).toBe("WAITING");
    setTime("14:30");
    expect(await core.syncTurns()).toBe(true);
    expect(await core.syncTurns()).toBe(false);
    setTime("14:42");
    expect((await list()).waiting[0]).toMatchObject({
      calledAt: at("14:30").toISOString(), turn: { isNow: true, technicianName: "Aisha", freeUntil: { at: at("19:00").toISOString(), closes: true } },
    });
  });

  it("counts everyone who came, including those who never joined", async () => {
    await post("/start", { serviceIds: [serviceId] }).expect(201);
    const id = await add("Peris");
    await add("Esther");
    await post(`/${id}/left`, { reason: "NO_ANSWER" }).expect(204);
    await post("/did-not-stay", { serviceIds: [serviceId], reason: "TOO_LONG" }).expect(201);
    expect((await list()).counts).toEqual({ came: 4, served: 1, waiting: 1, left: 2 });
    await post(`/${id}/start`).expect(409);
  });

  it("refuses when there is no time left today", async () => {
    setTime("18:00");
    expect((await post("", { serviceIds: [serviceId] }).expect(409)).body.error.code).toBe("CANNOT_START");
  });

  it("texts them once, only when it is their turn and they gave a number", async () => {
    await block(AISHA, "13:00", "14:30");
    const id = await add("Peris", { phone: "254711000111" });
    await post(`/${id}/sms`).expect(409);
    setTime("14:30");
    await post(`/${id}/sms`).expect(204);
    await post(`/${id}/sms`).expect(204);
    const sent = await prisma.notification.findMany({ where: { walkInId: id } });
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent)).not.toContain("254711000111");
  });
});

describe("when a booked client is late", () => {
  const LATE = "00000000-0000-4000-8000-000000000004";
  beforeEach(async () => { await createBooking({ appointmentAt: at("14:00"), status: "APPROVED" }); });

  it("keeps their chair, then offers it after a no-show", async () => {
    setTime("14:20");
    await add("Halima");
    expect((await list()).waiting[0].turn.isNow).toBe(false);
    setTime("14:31");
    const freed = await request(app).get(`/api/v1/walk-ins/if-freed/${LATE}`).set(authHeader()).expect(200);
    expect(freed.body.data).toMatchObject({
      free: { closes: true }, next: { name: "Halima", services: ["Classic Manicure"], doneAt: at("15:31").toISOString() },
    });
    await request(app).post(`/api/v1/bookings/${LATE}/no-show`).set(authHeader()).send({}).expect(200);
    expect((await list()).waiting[0].turn).toMatchObject({ isNow: true, technicianId: AISHA });
  });

  it("knows a visit that began late ends late", async () => {
    setTime("14:20");
    const res = await request(app).post(`/api/v1/bookings/${LATE}/arrived`).set(authHeader()).send({}).expect(200);
    expect(res.body.data.arrivedAt).toBe(at("14:20").toISOString());
    await add("Halima");
    expect((await list()).waiting[0].turn.start).toBe(at("15:35").toISOString()); // 14:20 + 1 h + clean-up
  });

  it("counts a visit that runs over until it is marked done, and an early finish frees the time", async () => {
    await request(app).post(`/api/v1/bookings/${LATE}/arrived`).set(authHeader()).send({}).expect(200);
    setTime("15:40");
    await add("Halima");
    expect((await list()).waiting[0].turn.start).toBe(at("15:55").toISOString());

    setTime("14:30");
    await request(app).post(`/api/v1/bookings/${LATE}/complete`).set(authHeader()).send({}).expect(200);
    expect(await prisma.calendarEntry.findFirstOrThrow({ where: { bookingId: LATE } })).toMatchObject({ endsAt: at("14:30"), busyUntil: at("14:45") });
    expect((await list()).waiting[0].turn.start).toBe(at("14:45").toISOString());
  });
});

describe("privacy", () => {
  it("never sends a phone number with the list, and gives technicians first names only", async () => {
    await add("Peris Wambui", { phone: "254711000111" });
    const [owner, staff] = [await list(), await list("STAFF")];
    expect(owner.waiting[0]).toMatchObject({ name: "Peris Wambui", hasPhone: true });
    expect(staff.waiting[0].name).toBe("Peris");
    expect(JSON.stringify([owner, staff])).not.toContain("711000111");
  });

  it("hides a colleague's walk-in from a technician, but not their own", async () => {
    await addNjeri();
    await linkStaffLogin(NJERI);
    const start = async (technicianId: string) =>
      (await post("/start", { serviceIds: [serviceId], name: "Faith Achieng", phone: "254711000111", technicianId, why: "OTHER" }, "STAFF").expect(201)).body.data.bookingId;
    const seen = async (id: string) => (await request(app).get(`/api/v1/bookings/${id}`).set(authHeader("STAFF")).expect(200)).body.data;
    expect((await seen(await start(AISHA))).customer).toEqual({ id: null, name: "Faith", phone: null, email: null });
    expect((await seen(await start(NJERI))).customer).toMatchObject({ name: "Faith Achieng", phone: "254711000111" });
    const day = await request(app).get(`/api/v1/calendar?date=${DATE}`).set(authHeader("STAFF")).expect(200);
    expect(JSON.stringify(day.body).match(/254711000111/g)).toHaveLength(1);
  });

  it("saves a client only when they agree, and only with a name and number", async () => {
    await add("Peris", { phone: "254711000111" });
    expect(await prisma.customer.count()).toBe(1);
    await post("", { serviceIds: [serviceId], name: "Esther", save: true }).expect(422);
    await add("Esther", { phone: "254711000222", save: true });
    expect(await prisma.customer.findUnique({ where: { phone: "254711000222" } })).toMatchObject({ name: "Esther", consentGiven: true });
  });

  it("payments show a walk-in's name, never their number", async () => {
    const { bookingId } = (await post("/start", { serviceIds: [serviceId], name: "Faith", phone: "254711000111" }).expect(201)).body.data;
    const list = await request(app).get("/api/v1/payments?search=faith").set(authHeader()).expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].booking).toMatchObject({ id: bookingId, customer: { id: null, name: "Faith" } });
    const one = await request(app).get(`/api/v1/payments/${list.body.data[0].id}`).set(authHeader()).expect(200);
    expect(one.body.data.booking.customer.name).toBe("Faith");
    expect(JSON.stringify([list.body, one.body])).not.toContain("711000111");
  });

  it("removes names and numbers after the day, and closes the list", async () => {
    await add("Peris", { phone: "254711000111" });
    await core.closeDays(at("23:59"));
    expect((await prisma.walkIn.findFirstOrThrow()).name).toBe("Peris");
    await core.closeDays(fromNairobi(addDays(DATE, 1), "00:01"));
    expect(await prisma.walkIn.findFirstOrThrow()).toMatchObject({ name: null, phone: null, status: "LEFT", leftReason: "NOT_RECORDED" });
  });

  it("only signed-in staff", async () => {
    await request(app).get("/api/v1/walk-ins").expect(401);
  });
});

describe("the database itself", () => {
  it("refuses a normal booking without a client", async () => {
    const booking = { reference: "X1", appointmentAt: at("16:00"), durationMinutes: 60, priceKes: 1, status: "CANCELLED" as const };
    await expect(prisma.booking.create({ data: booking })).rejects.toThrow(/bookings_client_known/);
    await expect(prisma.booking.create({ data: { ...booking, source: "WALK_IN" } })).resolves.toBeTruthy();
  });

  it("refuses a walk-in that left without a reason, or started without a booking", async () => {
    await expect(prisma.walkIn.create({ data: { status: "LEFT" } })).rejects.toThrow(/walk_ins_left_has_reason/);
    await expect(prisma.walkIn.create({ data: { status: "STARTED" } })).rejects.toThrow(/walk_ins_started_has_booking/);
  });
});
