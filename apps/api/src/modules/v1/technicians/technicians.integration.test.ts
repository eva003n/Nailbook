import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { addDays, fromNairobi, nairobiDate } from "@nailbook/core";
import {
  authHeader, clearAll, createBooking, createBusinessHours, createCustomer, createService, createTestApp, createUser, TECHNICIAN_ID,
} from "../../../../test/helpers.js";

const app = createTestApp();
const DATE = addDays(nairobiDate(), 3);
const week = (over: object = {}) =>
  Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startTime: "09:00", endTime: "17:00", isWorking: true, ...over }));

let serviceId: string;
beforeEach(async () => {
  await clearAll();
  await createUser();
  await createBusinessHours();
  await createCustomer();
  serviceId = (await createService()).id;
});

const patch = (body: object) => request(app).patch(`/api/v1/technicians/${TECHNICIAN_ID}`).set(authHeader()).send(body);

describe("technicians", () => {
  it("the owner adds one; technicians can look but not change", async () => {
    const created = await request(app).post("/api/v1/technicians").set(authHeader()).send({ name: "Njeri", serviceIds: [serviceId], workingHours: week() });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: "Njeri", serviceIds: [serviceId], isActive: true });
    expect((await request(app).post("/api/v1/technicians").set(authHeader("STAFF")).send({ name: "X1" })).status).toBe(403);
    expect((await request(app).get("/api/v1/technicians").set(authHeader("STAFF"))).body.data).toHaveLength(2);
  });

  it("warns about affected bookings before saving, then saves when confirmed", async () => {
    const booking = await createBooking({ appointmentAt: fromNairobi(DATE, "17:30"), status: "APPROVED" });
    const warned = await patch({ workingHours: week() });
    expect(warned.status).toBe(409);
    expect(warned.body.error).toMatchObject({
      code: "BOOKINGS_AFFECTED", details: { bookings: [{ reference: booking.reference, reason: "Outside the new working hours" }] },
    });
    expect((await patch({ workingHours: week(), confirm: true })).status).toBe(200);
    expect((await patch({ isActive: false })).body.error.code).toBe("BOOKINGS_AFFECTED");
    expect((await patch({ serviceIds: [] })).body.error.code).toBe("BOOKINGS_AFFECTED");
  });

  it("rejects a break outside working hours", async () => {
    expect((await patch({ workingHours: week({ breakStart: "08:00", breakEnd: "09:30" }) })).status).toBe(400);
  });

  it("time off is refused over a booking, and hides free times once saved", async () => {
    await createBooking({ appointmentAt: fromNairobi(DATE, "10:00"), status: "APPROVED" });
    const url = `/api/v1/technicians/${TECHNICIAN_ID}/time-off`;
    const off = (from: string, to: string) =>
      request(app).post(url).set(authHeader()).send({ startsAt: fromNairobi(DATE, from).toISOString(), endsAt: fromNairobi(DATE, to).toISOString() });

    const refused = await off("09:00", "12:00");
    expect(refused.body.error).toMatchObject({ code: "TIME_OFF_CLASHES", details: { bookings: [{ customerName: "Jane Wanjiku" }] } });

    const saved = await off("12:00", "19:00");
    expect(saved.status).toBe(201);
    const times = async () => {
      const res = await request(app).get(`/api/v1/public/slots/availability?serviceIds=${serviceId}&date=${DATE}`);
      return (res.body.data.slots as Array<{ time: string; available: boolean }>).filter((s) => s.available).map((s) => s.time);
    };
    expect(await times()).not.toContain("14:00");
    await request(app).delete(`${url}/${saved.body.data.timeOff[0].id}`).set(authHeader());
    expect(await times()).toContain("14:00");
  });

  it("the calendar shows one day with every technician's bookings", async () => {
    const booking = await createBooking({ appointmentAt: fromNairobi(DATE, "10:00") });
    const res = await request(app).get(`/api/v1/calendar?date=${DATE}`).set(authHeader("STAFF"));
    expect(res.body.data.technicians[0]).toMatchObject({
      name: "Aisha", hours: { startTime: "08:00" }, entries: [{ kind: "BOOKING", booking: { reference: booking.reference } }],
    });
    const next = await request(app).get(`/api/v1/calendar?date=${addDays(DATE, 1)}`).set(authHeader());
    expect(next.body.data.technicians[0].entries).toEqual([]);
  });
});

describe("clients managing their own booking", () => {
  const mine = "/api/v1/public/bookings";
  it("reschedules and cancels with the reference and phone, and only then", async () => {
    const { reference } = await createBooking({ appointmentAt: fromNairobi(DATE, "10:00"), status: "APPROVED" });
    const to = fromNairobi(DATE, "15:00").toISOString();
    expect((await request(app).post(`${mine}/${reference}/reschedule`).send({ phone: "0799999999", appointmentAt: to })).status).toBe(404);

    const times = await request(app).get(`${mine}/${reference}/times?phone=0712345678&date=${DATE}`);
    expect(times.body.data.slots.find((s: { time: string }) => s.time === "10:15").available).toBe(true); // its own time is free

    const rescheduled = await request(app).post(`${mine}/${reference}/reschedule`).send({ phone: "0712345678", appointmentAt: to });
    expect(rescheduled.body.data).toMatchObject({ status: "APPROVED", appointmentAt: to, technicianName: "Aisha" });

    const cancelled = await request(app).post(`${mine}/${reference}/cancel`).send({ phone: "0712345678" });
    expect(cancelled.body.data).toMatchObject({ status: "CANCELLED", canChange: false, canPay: false });
    expect((await request(app).post(`${mine}/${reference}/cancel`).send({ phone: "0712345678" })).status).toBe(409);
  });

  it("technicians don't receive salon income", async () => {
    const staff = await request(app).get("/api/v1/dashboard/stats").set(authHeader("STAFF"));
    expect(Object.keys(staff.body.data).sort()).toEqual(["pendingCount", "todayBookingsCount"]);
  });
});
