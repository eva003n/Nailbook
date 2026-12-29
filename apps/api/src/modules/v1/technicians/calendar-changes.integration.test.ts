/** One-date changes, time off, sick-day cover and leave, against a real database. */
import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { addDays, fromNairobi, nairobiDate } from "@nailbook/core";
import {
  authHeader, clearAll, createBooking, createBusinessHours, createCustomer, createService, createTechnician, createTestApp, createUser,
  linkStaffLogin, TECHNICIAN_ID,
} from "../../../../test/helpers.js";
import { prisma } from "../../../shared/lib/prisma.js";
import { countDaysOff, weeksWithoutRest } from "./leave.js";

type Role = "OWNER" | "STAFF" | "RECEPTIONIST";
const app = createTestApp();
const DATE = addDays(nairobiDate(), 3);
const SECOND = "00000000-0000-4000-8000-0000000000a2";
const url = `/api/v1/technicians/${TECHNICIAN_ID}`;
let serviceId: string;

const call = (method: "get" | "post" | "put" | "delete" | "patch", path: string, role: Role = "OWNER", body?: object) => {
  const req = request(app)[method](path).set(authHeader(role));
  return body ? req.send(body) : req;
};
const freeTimes = async (technicianId = TECHNICIAN_ID) => {
  const res = await request(app).get(`/api/v1/public/slots/availability?serviceIds=${serviceId}&date=${DATE}&technicianId=${technicianId}`);
  return ((res.body.data?.slots ?? []) as Array<{ time: string; available: boolean }>).filter((s) => s.available).map((s) => s.time);
};
const period = (from: string, to: string) => ({ startsAt: fromNairobi(DATE, from).toISOString(), endsAt: fromNairobi(DATE, to).toISOString() });

beforeEach(async () => {
  await clearAll();
  await createUser();
  await createBusinessHours();
  await createCustomer();
  serviceId = (await createService()).id;
});

describe("one date", () => {
  it("wins over the normal week, break included, and can be undone", async () => {
    const saved = await call("put", `${url}/days/${DATE}`, "OWNER", { isWorking: true, startTime: "12:00", endTime: "16:00", breakStart: "13:15", breakEnd: "14:00" });
    expect(saved.body.data.dayChanges).toMatchObject([{ date: DATE, startTime: "12:00" }]);
    expect(await freeTimes()).toEqual(["12:00", "14:00", "14:15", "14:30", "14:45"]);
    // The database holds the changed break too.
    await expect(createBooking({ appointmentAt: fromNairobi(DATE, "13:00") })).rejects.toThrow();
    const day = await call("get", `/api/v1/calendar?date=${DATE}`, "STAFF");
    expect(day.body.data.technicians[0].hours).toMatchObject({ startTime: "12:00", breakStart: "13:15" });
    expect((await call("delete", `${url}/days/${DATE}`)).status).toBe(200);
    expect(await freeTimes()).toContain("08:00");
  });

  it("warns about bookings first, is the owner's to change, and respects a closed salon", async () => {
    const { reference } = await createBooking({ appointmentAt: fromNairobi(DATE, "10:00"), status: "APPROVED" });
    const off = (body: object = {}) => call("put", `${url}/days/${DATE}`, "OWNER", { isWorking: false, ...body });
    expect((await off()).body.error).toMatchObject({ code: "BOOKINGS_AFFECTED", details: { bookings: [{ reference }] } });
    expect((await off({ confirm: true })).status).toBe(200);
    expect(await freeTimes()).toEqual([]);
    for (const role of ["STAFF", "RECEPTIONIST"] as const) expect((await call("put", `${url}/days/${DATE}`, role, { isWorking: false })).status).toBe(403);
    expect((await call("put", `${url}/days/${addDays(nairobiDate(), -1)}`, "OWNER", { isWorking: false })).body.error.code).toBe("DATE_IN_PAST");
    expect((await call("put", `${url}/days/${DATE}`, "OWNER", { isWorking: true })).status).toBe(400);
    await prisma.businessHours.updateMany({ data: { isActive: false } });
    expect((await call("put", `${url}/days/${DATE}`, "OWNER", { isWorking: true, startTime: "09:00", endTime: "12:00" })).body.error.code).toBe("SALON_CLOSED");
  });
});

describe("asking for time off", () => {
  const requests = "/api/v1/technicians/time-off-requests";
  beforeEach(() => linkStaffLogin());
  const ask = (from = "09:00", to = "12:00") => call("post", requests, "STAFF", { ...period(from, to), type: "LEAVE", note: "Family" });

  it("doesn't block the calendar until the owner approves", async () => {
    const asked = await ask();
    expect(asked.body.data).toMatchObject({ status: "WAITING", type: "LEAVE", technician: { name: "Aisha" } });
    expect(await freeTimes()).toContain("09:00");
    const path = `${requests}/${asked.body.data.id}`;
    for (const role of ["STAFF", "RECEPTIONIST"] as const) expect((await call("post", `${path}/approve`, role)).status).toBe(403);
    expect((await call("post", `${path}/approve`)).body.data.status).toBe("APPROVED");
    expect(await freeTimes()).not.toContain("09:00");
    expect((await call("post", `${path}/refuse`, "OWNER", { reason: "Busy" })).body.error.code).toBe("ALREADY_ANSWERED");
  });

  it("can't be approved over a booking, and can be refused or withdrawn", async () => {
    await createBooking({ appointmentAt: fromNairobi(DATE, "10:00"), status: "APPROVED" });
    const [first, second] = [(await ask()).body.data, (await ask("14:00", "15:00")).body.data];
    const clash = await call("post", `${requests}/${first.id}/approve`);
    expect(clash.body.error).toMatchObject({ code: "TIME_OFF_CLASHES", details: { bookings: [{ customerName: "Jane Wanjiku" }] } });
    expect((await prisma.timeOffRequest.findUniqueOrThrow({ where: { id: first.id } })).status).toBe("WAITING");
    expect((await call("post", `${requests}/${first.id}/refuse`, "OWNER", { reason: "Fully booked" })).body.data).toMatchObject({ status: "REFUSED", answer: "Fully booked" });
    expect((await call("post", `${requests}/${second.id}/withdraw`, "STAFF")).body.data.status).toBe("WITHDRAWN");
    expect((await call("get", requests, "STAFF")).body.data).toHaveLength(2);
    // In these tests every role signs in as the same person, so unlink them first.
    await prisma.technician.update({ where: { id: TECHNICIAN_ID }, data: { userId: null } });
    expect((await call("get", requests, "RECEPTIONIST")).body.data).toEqual([]);
  });

  it("approving and booking the same time at once: only one wins", async () => {
    for (let i = 0; i < 6; i++) {
      const time = `${10 + i}:00`;
      const { id } = (await ask(time, `${10 + i}:45`)).body.data;
      const [approved, booked] = await Promise.all([
        call("post", `${requests}/${id}/approve`),
        request(app).post("/api/v1/public/bookings").send({
          name: "Mary A", phone: "0722000001", serviceIds: [serviceId], appointmentAt: fromNairobi(DATE, time).toISOString(), consent: true,
        }),
      ]);
      expect([approved.status === 200, booked.status === 201].filter(Boolean)).toHaveLength(1);
      await prisma.booking.updateMany({ data: { status: "CANCELLED" } });
      await prisma.calendarEntry.updateMany({ data: { isActive: false } });
    }
  });

  it("only the owner and that person see why", async () => {
    await call("post", `${url}/time-off`, "OWNER", { ...period("09:00", "12:00"), type: "SICK", note: "Clinic" });
    const seen = async (role: Role) => {
      const [technician, day] = await Promise.all([call("get", url, role), call("get", `/api/v1/calendar?date=${DATE}`, role)]);
      return JSON.stringify([technician.body, day.body]);
    };
    expect(await seen("OWNER")).toContain("Clinic");
    expect(await seen("STAFF")).toContain("Clinic"); // it is their own
    await prisma.technician.update({ where: { id: TECHNICIAN_ID }, data: { userId: null } });
    for (const role of ["STAFF", "RECEPTIONIST"] as const) {
      expect(await seen(role)).not.toContain("Clinic");
      expect(await seen(role)).not.toContain("SICK");
    }
  });
});

describe("off at short notice", () => {
  it("stops new bookings, changes none, and lists who is free for each", async () => {
    await createTechnician({ id: SECOND, name: "Njeri", sortOrder: 1 });
    await createTechnician({ id: "00000000-0000-4000-8000-0000000000a3", name: "Zawadi", sortOrder: 2 });
    const free = await createBooking({ appointmentAt: fromNairobi(DATE, "10:00"), status: "APPROVED" });
    const busy = await createBooking({ id: "00000000-0000-4000-8000-000000000014", appointmentAt: fromNairobi(DATE, "14:00"), status: "APPROVED" });
    await createBooking({ id: "00000000-0000-4000-8000-000000000015", technicianId: SECOND, appointmentAt: fromNairobi(DATE, "14:30"), status: "APPROVED" });

    const sick = await call("post", `${url}/days/${DATE}/sick`, "RECEPTIONIST");
    expect(sick.body.data.bookings).toMatchObject([
      { reference: free.reference, freeTechnicians: [{ name: "Njeri" }, { name: "Zawadi" }].reverse() },
      { reference: busy.reference, freeTechnicians: [{ name: "Zawadi" }] },
    ]);
    expect(await freeTimes()).toEqual([]);
    expect(await prisma.booking.count({ where: { status: "APPROVED" } })).toBe(3);
    expect(await prisma.notification.count()).toBe(0);
    expect((await call("post", `${url}/days/${DATE}/sick`, "STAFF")).status).toBe(403);

    const handed = await request(app).post(`/api/v1/bookings/${free.id}/reschedule`).set(authHeader("RECEPTIONIST")).set("Idempotency-Key", "h")
      .send({ appointmentAt: free.appointmentAt.toISOString(), technicianId: SECOND });
    expect(handed.body.data).toMatchObject({ durationMinutes: 60, services: [{ technician: { name: "Njeri" } }] });
    expect((await call("get", `${url}/cover?date=${DATE}`, "RECEPTIONIST")).body.data.bookings).toHaveLength(1);
  });

  it("is counted as one sick day, and undoing it removes the count", async () => {
    const year = Number(DATE.slice(0, 4));
    const leave = async () => (await call("get", `${url}/leave?year=${year}`)).body.data;
    await call("post", `${url}/days/${DATE}/sick`);
    await call("post", `${url}/days/${DATE}/sick`);
    expect(await leave()).toMatchObject({ allowance: 21, taken: 0, left: 21, sickDays: 1 });
    await call("delete", `${url}/days/${DATE}`);
    expect(await leave()).toMatchObject({ sickDays: 0 });
  });
});

describe("leave", () => {
  it("the owner sets the days; only the owner and that person see them", async () => {
    await call("post", `${url}/time-off`, "OWNER", { ...period("00:00", "23:59"), type: "LEAVE" });
    await call("patch", url, "OWNER", { leaveDays: 24 });
    const path = `${url}/leave?year=${DATE.slice(0, 4)}`;
    expect((await call("get", path)).body.data).toMatchObject({ allowance: 24, taken: 1, left: 23 });
    for (const role of ["STAFF", "RECEPTIONIST"] as const) expect((await call("get", path, role)).status).toBe(404);
    await linkStaffLogin();
    expect((await call("get", path, "STAFF")).status).toBe(200);
  });

  // 2027-01-04 is a Monday. Works Monday to Friday, 08:00 to 17:00.
  const week = Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startTime: "08:00", endTime: "17:00", isWorking: dayOfWeek > 0 && dayOfWeek < 6 }));
  const off = (from: string, fromTime: string, to: string, toTime: string) => ({ startsAt: fromNairobi(from, fromTime), endsAt: fromNairobi(to, toTime) });
  it("counts working days only, in halves, inside the year", () => {
    expect(countDaysOff([off("2027-01-04", "00:00", "2027-01-11", "00:00")], 2027, week)).toBe(5);
    expect(countDaysOff([off("2027-01-04", "08:00", "2027-01-04", "12:30")], 2027, week)).toBe(0.5);
    expect(countDaysOff([off("2027-01-04", "08:00", "2027-01-04", "12:30"), off("2027-01-04", "13:00", "2027-01-04", "17:00")], 2027, week)).toBe(1);
    expect(countDaysOff([off("2026-12-31", "00:00", "2027-01-02", "00:00")], 2027, week)).toBe(1);
  });

  it("finds weeks without a rest day", () => {
    const every = week.map((d) => ({ ...d, isWorking: true }));
    const look = (extra: object = {}) => weeksWithoutRest({ from: "2027-01-06", weeks: 2, week: every, changes: [], timeOff: [], ...extra });
    expect(look()).toEqual(["2027-01-04", "2027-01-11"]);
    expect(look({ changes: [{ date: "2027-01-10", isWorking: false }] })).toEqual(["2027-01-11"]);
    expect(look({ timeOff: [off("2027-01-12", "00:00", "2027-01-13", "00:00")] })).toEqual(["2027-01-04"]);
    expect(look({ week })).toEqual([]);
  });
});
