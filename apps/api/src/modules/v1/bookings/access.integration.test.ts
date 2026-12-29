/** Technicians share the schedule, not each other's clients. */
import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { addDays, fromNairobi, nairobiDate } from "@nailbook/core";
import {
  authHeader, clearAll, createBooking, createBusinessHours, createCustomer, createService, createTechnician, createTestApp, createUser,
  linkStaffLogin, TECHNICIAN_ID,
} from "../../../../test/helpers.js";
import { prisma } from "../../../shared/lib/prisma.js";

const app = createTestApp();
const DATE = addDays(nairobiDate(), 3);
const COLLEAGUE = "00000000-0000-4000-8000-0000000000a2";
const SECRETS = ["Wanjiku", "Otieno", "254712345678", "254722000111", "jane@example.com", "Allergic", "Private"];

type Role = "OWNER" | "STAFF";
const get = (path: string, role: Role = "STAFF") => request(app).get(`/api/v1${path}`).set(authHeader(role));
const post = (path: string, body: object = {}, role: Role = "STAFF") => request(app).post(`/api/v1${path}`).set(authHeader(role)).send(body);
const patch = (path: string, body: object, role: Role = "STAFF") => request(app).patch(`/api/v1${path}`).set(authHeader(role)).send(body);

let serviceId: string;
let janeId: string;
let peterId: string;
let mine: { id: string; reference: string };
let theirs: { id: string; reference: string };

/** The signed-in technician serves Peter; a colleague serves Jane. */
beforeEach(async () => {
  await clearAll();
  await createUser();
  await createBusinessHours();
  await createTechnician();
  await createTechnician({ id: COLLEAGUE, name: "Njeri" });
  serviceId = (await createService()).id;
  await linkStaffLogin();
  janeId = (await createCustomer()).id;
  peterId = (await createCustomer({ id: "00000000-0000-4000-8000-000000000012", name: "Peter Otieno", phone: "254722000111" })).id;
  await prisma.customer.update({ where: { id: janeId }, data: { email: "jane@example.com" } });
  mine = await createBooking({ customerId: peterId, appointmentAt: fromNairobi(DATE, "10:00"), status: "APPROVED" });
  theirs = await createBooking({
    id: "00000000-0000-4000-8000-000000000014", customerId: janeId, technicianId: COLLEAGUE,
    appointmentAt: fromNairobi(DATE, "10:00"), status: "APPROVED",
  });
  await prisma.booking.update({ where: { id: theirs.id }, data: { notes: "Allergic to acetone" } });
  await prisma.bookingStatusHistory.create({ data: { bookingId: theirs.id, toStatus: "APPROVED", actorType: "OWNER", reason: "Private" } });
  await prisma.payment.update({ where: { bookingId_kind: { bookingId: theirs.id, kind: "FULL" } }, data: { phoneNumber: "254712345678", metadata: { from: "254712345678" } } });
});

const expectNoSecrets = (body: unknown, allowed: string[] = []) => {
  for (const secret of SECRETS.filter((s) => !allowed.includes(s))) expect(JSON.stringify(body)).not.toContain(secret);
};
const PETER = ["Otieno", "254722000111"];

describe("a colleague's booking", () => {
  it("shows the time, service and technician, but only the client's first name", async () => {
    const res = await get(`/bookings/${theirs.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      limited: true, reference: theirs.reference, notes: null, customerId: null,
      customer: { id: null, name: "Jane", phone: null, email: null }, services: [{ technician: { name: "Njeri" } }],
    });
    expectNoSecrets(res.body);
  });

  it("is limited in every list, while the technician's own stays complete", async () => {
    for (const path of ["/bookings", `/bookings?date=${DATE}`, `/calendar?date=${DATE}`]) {
      const res = await get(path);
      expect(res.status).toBe(200);
      expectNoSecrets(res.body, PETER);
      expect(JSON.stringify(res.body)).toContain("Peter Otieno");
      expect(JSON.stringify(res.body)).toContain(theirs.reference);
      expect(JSON.stringify(res.body)).not.toContain(janeId);
    }
    const startsAt = fromNairobi(nairobiDate(), "12:00");
    const endsAt = fromNairobi(nairobiDate(), "13:00");
    await prisma.$transaction([
      prisma.booking.updateMany({ data: { appointmentAt: startsAt } }),
      prisma.calendarEntry.updateMany({ data: { startsAt, endsAt, busyUntil: endsAt } }),
    ]);
    const today = await get("/bookings/today");
    expect(today.body.data).toHaveLength(2);
    expectNoSecrets(today.body, PETER);
  });

  it("can't be found by the client's name, phone or id, only by reference", async () => {
    const count = async (query: string, role?: Role) => (await get(`/bookings?${query}`, role)).body.meta.total;
    expect(await count("search=Wanjiku")).toBe(0);
    expect(await count("search=0712345678")).toBe(0);
    expect(await count(`customerId=${janeId}`)).toBe(0);
    expect(await count(`search=${theirs.reference}`)).toBe(1);
    expect(await count("search=Otieno")).toBe(1);
    expect(await count("search=Wanjiku", "OWNER")).toBe(1);
  });

  it("can't be changed or charged, and stays as it was", async () => {
    const at = fromNairobi(DATE, "15:00").toISOString();
    const url = `/bookings/${theirs.id}`;
    const refused = [
      await post(`${url}/cancel`), await post(`${url}/reschedule`, { appointmentAt: at, technicianId: TECHNICIAN_ID }),
      await post(`${url}/complete`), await post(`${url}/no-show`), await patch(url, { notes: "x" }),
      await post("/payments/stk-push", { bookingId: theirs.id, phoneNumber: "254712345678" }),
    ];
    expect(refused.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403]);
    expect(await prisma.booking.findUnique({ where: { id: theirs.id } })).toMatchObject({ status: "APPROVED", notes: "Allergic to acetone" });
    expect((await post("/bookings/3f0c5b2d-1a9e-4d8f-9c6e-2b7a1f3d5c8e/cancel")).status).toBe(404);
  });

  it("the payment and client can't be opened", async () => {
    const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId_kind: { bookingId: theirs.id, kind: "FULL" } } });
    expect((await get(`/payments/${payment.id}`)).status).toBe(404);
    expect((await get(`/customers/${janeId}`)).status).toBe(404);
    expect((await get(`/customers/${janeId}/bookings`)).body.data).toEqual([]);
    expect((await get(`/customers/${janeId}/payments`)).body.data).toEqual([]);
  });
});

describe("a technician's own booking", () => {
  it("is complete, and can be changed", async () => {
    expect((await get(`/bookings/${mine.id}`)).body.data).toMatchObject({
      limited: false, customer: { id: peterId, name: "Peter Otieno", phone: "254722000111" },
    });
    expect((await patch(`/bookings/${mine.id}`, { notes: "Short nails" })).body.data.notes).toBe("Short nails");
    expect((await post(`/bookings/${mine.id}/cancel`)).body.data.status).toBe("CANCELLED");
  });

  it("becomes limited once they give it to a colleague", async () => {
    const res = await post(`/bookings/${mine.id}/reschedule`, { appointmentAt: fromNairobi(DATE, "15:00").toISOString(), technicianId: COLLEAGUE });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ limited: true, customer: { id: null, name: "Peter", phone: null } });
  });
});

describe("clients", () => {
  it("technicians list and open only their own clients, and can't edit them", async () => {
    const list = await get("/customers");
    expect(list.body.data.map((c: { name: string }) => c.name)).toEqual(["Peter Otieno"]);
    expect((await get("/customers?search=Jane")).body.data).toEqual([]);
    expect((await get(`/customers/${peterId}`)).body.data.phone).toBe("254722000111");
    expect((await patch(`/customers/${peterId}`, { name: "Someone" })).status).toBe(403);
    expect((await patch(`/customers/${peterId}`, { name: "Peter O" }, "OWNER")).status).toBe(200);
  });

  it("finds a client to book by full phone number, with a first name only", async () => {
    expect((await post("/customers/lookup", { phone: "254712345678" })).body.data).toEqual({ id: janeId, name: "Jane" });
    expect((await post("/customers/lookup", { phone: "254799999999" })).body.data).toBeNull();
    expect((await post("/customers/lookup", { phone: "2547123" })).status).toBe(400);
  });

  it("limits how many numbers someone can try", async () => {
    const statuses = [];
    for (let i = 0; i < 31; i++) statuses.push((await post("/customers/lookup", { phone: "254799999999" })).status);
    expect(statuses.filter((s) => s === 429)).toHaveLength(1);
  });

  it("adding back a deleted client doesn't show their old details", async () => {
    await prisma.customer.update({ where: { id: janeId }, data: { deletedAt: new Date() } });
    const res = await post("/customers", { name: "Jane", phone: "254712345678" });
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toContain("jane@example.com");
  });

  it("can be booked with a colleague, and the answer is limited", async () => {
    const res = await post("/bookings", {
      customerId: janeId, serviceIds: [serviceId], technicianId: COLLEAGUE, appointmentAt: fromNairobi(DATE, "13:00").toISOString(),
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ limited: true, customer: { name: "Jane", phone: null } });
  });
});

it("the owner sees and changes everything", async () => {
  expect((await get(`/bookings/${theirs.id}`, "OWNER")).body.data).toMatchObject({
    limited: false, notes: "Allergic to acetone", customer: { name: "Jane Wanjiku", phone: "254712345678" },
  });
  expect(JSON.stringify((await get(`/calendar?date=${DATE}`, "OWNER")).body)).toContain("Jane Wanjiku");
  expect((await post(`/bookings/${theirs.id}/cancel`, {}, "OWNER")).status).toBe(200);
});
