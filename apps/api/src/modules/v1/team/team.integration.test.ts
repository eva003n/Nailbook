/** Logins: made by the owner, finished by the person through a one-time link, and ended at once when they leave. */
import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { addDays, fromNairobi, nairobiDate } from "@nailbook/core";
import {
  authHeader, clearAll, createBooking, createBusinessHours, createCustomer, createService, createTechnician, createTestApp, createUser,
  TECHNICIAN_ID, TEST_PASSWORD,
} from "../../../../test/helpers.js";
import { prisma } from "../../../shared/lib/prisma.js";

const app = createTestApp();
const PASSWORD = "purple nails on friday";
const OWNER_ID = "00000000-0000-4000-8000-000000000001";
type Role = "OWNER" | "STAFF" | "RECEPTIONIST";

const call = (method: "get" | "post" | "patch" | "delete", path: string, role: Role = "OWNER", body?: object) =>
  request(app)[method](`/api/v1${path}`).set(authHeader(role)).send(body);
const open = (path: string, body: object) => request(app).post(`/api/v1/auth/${path}`).send(body);
const login = (email: string, password: string) => open("login", { email, password });
const cookieOf = (res: request.Response) => String(res.headers["set-cookie"]).split(";")[0] ?? "";
const me = (cookie: string) => request(app).get("/api/v1/auth/me").set("Cookie", cookie);

const faith = { role: "RECEPTIONIST", name: "Faith Wambui", email: "Faith@Example.com" };
async function addFaith() {
  const res = await call("post", "/team", "OWNER", faith);
  expect(res.status).toBe(201);
  return res.body.data as { token: string; member: { id: string } };
}

beforeEach(async () => {
  await clearAll();
  await createUser();
});

describe("adding a login", () => {
  it("lets the person choose a password from the link, once, and log in", async () => {
    const { token, member } = await addFaith();
    expect(member).toMatchObject({ email: "faith@example.com", role: "RECEPTIONIST", hasPassword: false, isActive: true });
    expect((await login("faith@example.com", PASSWORD)).status).toBe(401);

    expect((await open("login-link", { token })).body.data).toEqual({ name: "Faith Wambui", email: "faith@example.com" });
    expect((await open("set-password", { token, password: "short" })).status).toBe(400);
    expect((await open("set-password", { token, password: PASSWORD })).status).toBe(204);
    expect((await login("FAITH@example.com", PASSWORD)).status).toBe(200);

    const again = await open("set-password", { token, password: "another long password" });
    expect(again.status).toBe(410);
    expect(again.body.error.code).toBe("LINK_EXPIRED");
  });

  it("lets only one of two people opening the link at once win", async () => {
    const { token } = await addFaith();
    const results = await Promise.all([1, 2, 3].map((n) => open("set-password", { token, password: `${PASSWORD} ${n}` })));
    expect(results.map((r) => r.status).sort()).toEqual([204, 410, 410]);
  });

  it("stores no usable link, and never sends password details back", async () => {
    const { token, member } = await addFaith();
    const row = await prisma.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(JSON.stringify(row)).not.toContain(token);
    const list = await call("get", "/team");
    expect(JSON.stringify(list.body)).not.toMatch(/passwordHash|loginLinkHash|\$2b\$/);
    expect(JSON.stringify(await prisma.auditLog.findMany())).not.toContain(token);
  });

  it("refuses an expired link", async () => {
    const { token, member } = await addFaith();
    await prisma.user.update({ where: { id: member.id }, data: { loginLinkExpiresAt: new Date(Date.now() - 1000) } });
    expect((await open("login-link", { token })).status).toBe(410);
    expect((await open("set-password", { token, password: PASSWORD })).status).toBe(410);
  });

  it("links a technician's login to them, and only one each", async () => {
    await createTechnician();
    const body = { role: "STAFF", name: "Aisha", email: "aisha@example.com", technicianId: TECHNICIAN_ID };
    const res = await call("post", "/team", "OWNER", body);
    expect(res.body.data.member.technician).toEqual({ id: TECHNICIAN_ID, name: "Aisha" });
    const second = await call("post", "/team", "OWNER", { ...body, email: "other@example.com" });
    expect(second.body.error.code).toBe("LOGIN_IN_USE");
    expect(await prisma.user.count({ where: { email: "other@example.com" } })).toBe(0);
  });

  it("refuses a used email, an owner role, and a technician's login without the technician", async () => {
    await addFaith();
    expect((await call("post", "/team", "OWNER", faith)).body.error.code).toBe("EMAIL_ALREADY_EXISTS");
    expect((await call("post", "/team", "OWNER", { ...faith, email: "a@example.com", role: "OWNER" })).status).toBe(400);
    expect((await call("post", "/team", "OWNER", { ...faith, email: "a@example.com", role: "STAFF" })).status).toBe(400);
  });
});

describe("who may do it", () => {
  it("is the owner only", async () => {
    const { member } = await addFaith();
    for (const role of ["STAFF", "RECEPTIONIST"] as const) {
      expect((await call("get", "/team", role)).status).toBe(403);
      expect((await call("post", "/team", role, faith)).status).toBe(403);
      expect((await call("post", `/team/${member.id}/link`, role)).status).toBe(403);
      expect((await call("patch", `/team/${member.id}`, role, { isActive: false })).status).toBe(403);
    }
    expect((await request(app).get("/api/v1/team")).status).toBe(401);
  });

  it("can't touch an owner's login, their own included", async () => {
    expect((await call("post", `/team/${OWNER_ID}/link`)).status).toBe(403);
    expect((await call("patch", `/team/${OWNER_ID}`, "OWNER", { isActive: false })).status).toBe(403);
  });
});

describe("ending access", () => {
  async function faithLoggedIn() {
    const { token, member } = await addFaith();
    await open("set-password", { token, password: PASSWORD });
    const cookie = cookieOf(await login("faith@example.com", PASSWORD));
    expect((await me(cookie)).status).toBe(200);
    return { id: member.id, cookie };
  }

  it("turning a login off logs them out at once and stops alerts and links", async () => {
    const { id, cookie } = await faithLoggedIn();
    await prisma.pushSubscription.create({ data: { userId: id, endpoint: "https://push.example.com/1", p256dh: "k", auth: "a" } });
    const link = await call("post", `/team/${id}/link`);
    expect((await call("patch", `/team/${id}`, "OWNER", { isActive: false })).status).toBe(200);

    expect((await me(cookie)).status).toBe(401);
    expect((await login("faith@example.com", PASSWORD)).status).toBe(401);
    expect((await open("set-password", { token: link.body.data.token, password: PASSWORD })).status).toBe(410);
    expect(await prisma.pushSubscription.count({ where: { userId: id } })).toBe(0);

    await call("patch", `/team/${id}`, "OWNER", { isActive: true });
    expect((await login("faith@example.com", PASSWORD)).status).toBe(200);
  });

  it("a new link keeps the old password until it is used, then logs out every device", async () => {
    const { id, cookie } = await faithLoggedIn();
    const first = (await call("post", `/team/${id}/link`)).body.data.token as string;
    const second = (await call("post", `/team/${id}/link`)).body.data.token as string;
    expect((await me(cookie)).status).toBe(200);
    expect((await open("set-password", { token: first, password: PASSWORD })).status).toBe(410);
    expect((await open("set-password", { token: second, password: "a brand new password" })).status).toBe(204);
    expect((await me(cookie)).status).toBe(401);
    expect((await login("faith@example.com", PASSWORD)).status).toBe(401);
  });

  it("changing a password logs out the other devices, not this one", async () => {
    const [phone, laptop] = [cookieOf(await login("owner@test.com", TEST_PASSWORD)), cookieOf(await login("owner@test.com", TEST_PASSWORD))];
    const res = await request(app).post("/api/v1/auth/change-password").set("Cookie", phone)
      .send({ currentPassword: TEST_PASSWORD, newPassword: PASSWORD });
    expect(res.status).toBe(204);
    expect((await me(phone)).status).toBe(200);
    expect((await me(laptop)).status).toBe(401);
  });
});

describe("the receptionist", () => {
  it("works with every client and booking and takes cash, but sees no income or settings", async () => {
    await createBusinessHours();
    const service = await createService();
    const customer = await createCustomer();
    const day = addDays(nairobiDate(), 3);
    const booking = await createBooking({ customerId: customer.id, appointmentAt: fromNairobi(day, "10:00"), status: "PENDING" });

    const details = await call("get", `/bookings/${booking.id}`, "RECEPTIONIST");
    expect(details.body.data).toMatchObject({ limited: false, customer: { name: "Jane Wanjiku", phone: "254712345678" } });
    expect(JSON.stringify((await call("get", `/calendar?date=${day}`, "RECEPTIONIST")).body)).toContain("254712345678");
    expect((await call("get", "/customers", "RECEPTIONIST")).body.data[0]).not.toHaveProperty("totalSpentKes");
    expect((await call("patch", `/customers/${customer.id}`, "RECEPTIONIST", { name: "Jane W" })).status).toBe(200);

    expect((await call("post", `/bookings/${booking.id}/approve`, "RECEPTIONIST", {})).status).toBe(200);
    const paid = await call("post", `/bookings/${booking.id}/mark-paid`, "RECEPTIONIST", { method: "CASH" });
    expect(paid.body.data.paymentStatus).toBe("SUCCESS");
    expect(await prisma.auditLog.findFirst({ where: { action: "payment.recorded" } })).toMatchObject({ actorType: "STAFF" });

    expect((await call("get", "/dashboard", "RECEPTIONIST")).body.data ?? {}).not.toHaveProperty("todayRevenueKes");
    expect((await call("get", "/payments", "RECEPTIONIST")).status).toBe(403);
    expect((await call("delete", `/customers/${customer.id}`, "RECEPTIONIST")).status).toBe(403);
    expect((await call("patch", `/services/${service.id}`, "RECEPTIONIST", { priceKes: 1 })).status).toBe(403);
  });

  it("can't settle a payment in review", async () => {
    await createBusinessHours();
    await createService();
    const customer = await createCustomer();
    const booking = await createBooking({ customerId: customer.id, appointmentAt: fromNairobi(addDays(nairobiDate(), 3), "10:00"), status: "APPROVED" });
    await prisma.payment.upsert({
      where: { bookingId_kind: { bookingId: booking.id, kind: "FULL" } }, update: { status: "IN_REVIEW" }, create: { bookingId: booking.id, amountKes: 1500, status: "IN_REVIEW" },
    });
    expect((await call("post", `/bookings/${booking.id}/mark-paid`, "RECEPTIONIST", { method: "CASH" })).status).toBe(403);
    expect((await call("post", `/bookings/${booking.id}/mark-paid`, "OWNER", { method: "CASH" })).status).toBe(200);
  });
});

it("the queue admin page is for the owner only", async () => {
  expect((await request(app).get("/api/v1/admin/queues")).status).toBe(401);
  for (const role of ["STAFF", "RECEPTIONIST"] as const) expect((await call("get", "/admin/queues", role)).status).toBe(403);
  expect((await call("get", "/admin/queues")).status).toBe(200);
});
