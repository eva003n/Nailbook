/** Deposits, held times, late cancellations and refunds, against a real database. */
import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import {
  addDays, BookingApplicationService, claimLateApprovals, fromNairobi, nairobiDate, openMinutesBetween, recordPaymentResult,
} from "@nailbook/core";
import {
  authHeader, clearAll, createBooking, createBusinessHours, createCustomer, createService, createTestApp, createUser, TECHNICIAN_ID,
} from "../../../../test/helpers.js";
import { prisma } from "../../../shared/lib/prisma.js";

const app = createTestApp();
const DATE = addDays(nairobiDate(), 5);
const PHONE = "0712345678";
const HOUR = 3_600_000;
const service = new BookingApplicationService(prisma);
let serviceId: string;
let rules: string;

const patchSettings = (body: object, role: "OWNER" | "STAFF" | "RECEPTIONIST" = "OWNER") =>
  request(app).patch("/api/v1/settings").set(authHeader(role)).send(body);
const book = (time = "10:00", over: object = {}) => request(app).post("/api/v1/public/bookings").send({
  name: "Jane Wanjiku", phone: PHONE, serviceIds: [serviceId], appointmentAt: fromNairobi(DATE, time).toISOString(), consent: true,
  acceptedRules: rules, ...over,
});
const mine = (reference: string, action: string, body: object = {}) =>
  request(app).post(`/api/v1/public/bookings/${reference}/${action}`).send({ phone: PHONE, ...body });
const load = (reference: string) =>
  prisma.booking.findUniqueOrThrow({ where: { reference }, include: { payments: true, refunds: true, acceptedPolicy: true, statusHistory: true } });

/** What the worker does when it sends a prompt. */
async function prompt(reference: string, checkoutRequestId: string) {
  const { payments } = await load(reference);
  const deposit = payments.find((p) => p.kind === "DEPOSIT")!;
  await prisma.payment.update({ where: { id: deposit.id }, data: { checkoutRequestId } });
  const attemptNumber = (await prisma.paymentTransaction.count({ where: { paymentId: deposit.id } })) + 1;
  await prisma.paymentTransaction.create({ data: { paymentId: deposit.id, attemptNumber, checkoutRequestId } });
}
const pay = (checkoutRequestId: string, amountKes = 751) => recordPaymentResult(prisma, {
  checkoutRequestId, outcome: "SUCCESS", resultCode: 0, resultDesc: "ok", amountKes, receiptNumber: `R${checkoutRequestId}`,
});
async function bookAndPay(time?: string) {
  const { reference } = (await book(time)).body.data as { reference: string };
  await prompt(reference, `ws_${reference}`);
  await pay(`ws_${reference}`);
  return reference;
}
const endHold = (reference: string, msAgo = 1000) =>
  prisma.booking.update({ where: { reference }, data: { holdExpiresAt: new Date(Date.now() - msAgo) } });

/** A booking and its calendar entry only ever change together. */
const moveTo = (id: string, at: Date, status?: "APPROVED") => {
  const end = new Date(at.getTime() + HOUR);
  return prisma.$transaction([
    prisma.booking.update({ where: { id }, data: { appointmentAt: at, ...(status ? { status } : {}) } }),
    prisma.calendarEntry.updateMany({ where: { bookingId: id }, data: { startsAt: at, endsAt: end, busyUntil: end } }),
  ]);
};

beforeEach(async () => {
  await clearAll();
  await createUser();
  await createBusinessHours();
  await createCustomer();
  serviceId = (await createService({ priceKes: 1501 })).id;
  await patchSettings({ depositsEnabled: true });
  rules = (await request(app).get("/api/v1/public/booking-rules")).body.data.version;
});

describe("salon rules", () => {
  it("only the owner reads or changes them, within limits, and it is audited", async () => {
    for (const role of ["STAFF", "RECEPTIONIST"] as const) {
      expect((await patchSettings({ depositPercent: 10 }, role)).status).toBe(403);
      expect((await request(app).get("/api/v1/settings").set(authHeader(role))).status).toBe(403);
    }
    for (const bad of [{ depositPercent: 0 }, { depositPercent: 101 }, { holdMinutes: 1 }, { pedicureChairs: 0 }, { unknown: 1 }, {}]) {
      expect((await patchSettings(bad)).status).toBe(400);
    }
    expect((await patchSettings({ depositPercent: 30, pedicureChairs: 2 })).body.data).toMatchObject({ depositPercent: 30, pedicureChairs: 2, holdMinutes: 15 });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "settings.updated" }, orderBy: { createdAt: "desc" } });
    expect(log).toMatchObject({ before: { depositPercent: 50 }, after: { depositPercent: 30 } });
  });

  it("deposits are off until the owner switches them on", async () => {
    await prisma.salonSettings.deleteMany();
    expect((await request(app).get("/api/v1/public/booking-rules")).body.data).toMatchObject({ depositsEnabled: false, text: [] });
    const res = await book("10:00", { acceptedRules: undefined });
    expect(res.body.data).toMatchObject({ status: "PENDING", deposit: null, canPay: false, canReschedule: true });
    expect(await prisma.notification.count({ where: { type: "BOOKING_CREATED" } })).toBeGreaterThan(0);
  });
});

describe("booking with a deposit", () => {
  it("holds the time, asks for half rounded up, and keeps the rules the client accepted", async () => {
    const res = await book();
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: "PENDING", amountDueKes: 751, promptOpen: true, deposit: { amountKes: 751, isPaid: false } });
    const saved = await load(res.body.data.reference);
    expect(saved.payments.map((p) => [p.kind, p.amountKes]).sort()).toEqual([["BALANCE", 750], ["DEPOSIT", 751]]);
    expect(saved.acceptedPolicy!.text).toContain("50% deposit");
    expect(saved.freeCancelUntil).toEqual(new Date(saved.appointmentAt.getTime() - 24 * HOUR));
    // Nobody is told about a booking that may never be paid.
    expect(await prisma.notification.count()).toBe(0);
    expect((await request(app).get("/api/v1/dashboard/stats").set(authHeader())).body.data.pendingCount).toBe(0);
  });

  it("refuses rules that weren't accepted or have changed, and saves nothing", async () => {
    expect((await book("10:00", { acceptedRules: undefined })).body.error.code).toBe("RULES_NOT_ACCEPTED");
    await patchSettings({ freeCancelHours: 48 });
    expect((await book()).body.error.code).toBe("RULES_NOT_ACCEPTED");
    expect(await prisma.booking.count()).toBe(0);
  });

  it("staff bookings need no deposit", async () => {
    const res = await request(app).post("/api/v1/bookings").set(authHeader("RECEPTIONIST")).send({
      customerId: "00000000-0000-4000-8000-000000000002", serviceIds: [serviceId], appointmentAt: fromNairobi(DATE, "10:00").toISOString(),
    });
    expect(res.body.data).toMatchObject({ depositKes: 0, holdExpiresAt: null, payment: { kind: "FULL", amountKes: 1501 } });
  });

  it("a paid deposit ends the hold; the balance can be paid once approved", async () => {
    const reference = await bookAndPay();
    const saved = await load(reference);
    expect(saved).toMatchObject({ status: "PENDING", holdExpiresAt: null, paymentStatus: "PENDING" });
    expect((await mine(reference, "pay", { phoneNumber: PHONE }).set("Idempotency-Key", "a")).status).toBe(422);
    const approved = await request(app).post(`/api/v1/bookings/${saved.id}/approve`).set(authHeader()).set("Idempotency-Key", "b").send({});
    expect(approved.body.data).toMatchObject({ status: "APPROVED", payment: { kind: "BALANCE", amountKes: 750 } });
    expect((await mine(reference, "pay", { phoneNumber: PHONE }).set("Idempotency-Key", "c")).body.data).toEqual({ status: "PENDING", amountKes: 750 });
    const cash = await request(app).post(`/api/v1/bookings/${saved.id}/mark-paid`).set(authHeader()).set("Idempotency-Key", "d").send({ method: "CASH" });
    expect(cash.body.data).toMatchObject({ paymentStatus: "SUCCESS" });
    const client = await request(app).get("/api/v1/customers").set(authHeader());
    expect(client.body.data[0].totalSpentKes).toBe(1501);
  });

  it("automatic approval confirms once, when the deposit is paid", async () => {
    await patchSettings({ autoApprove: true });
    const { reference } = (await book()).body.data;
    await prompt(reference, "ws_auto");
    expect(await pay("ws_auto")).toMatchObject({ change: "PAID", deposit: { approved: true } });
    expect((await load(reference)).status).toBe("APPROVED");
    expect(await pay("ws_auto")).toMatchObject({ change: "UNCHANGED" });
  });
});

describe("times that aren't paid for", () => {
  it("are freed after the hold, and someone else can book them", async () => {
    const { reference } = (await book()).body.data;
    expect(await service.releaseExpired()).toEqual([]);
    expect((await book("10:00", { phone: "0722000000" })).status).toBe(409);
    await endHold(reference);
    // No worker needed: the next booking frees it.
    expect((await book("10:00", { phone: "0722000000" })).status).toBe(201);
    const view = await request(app).get(`/api/v1/public/bookings/${reference}?phone=${PHONE}`);
    expect(view.body.data).toMatchObject({ status: "CANCELLED", canPay: false, deposit: { hasExpired: true, isPaid: false } });
    expect((await load(reference)).statusHistory.at(-1)).toMatchObject({ actorType: "SYSTEM", reason: "The deposit wasn't paid in time" });
  });

  it("M-Pesa is asked before a time is freed, and an unanswered prompt waits a few minutes", async () => {
    const { reference } = (await book()).body.data;
    await prompt(reference, "ws_1");
    await endHold(reference);
    expect(await service.releaseExpired(() => Promise.reject(new Error("no answer")))).toEqual([]);
    expect(await service.releaseExpired(async (id) => { await pay(id); })).toEqual([]);
    expect(await load(reference)).toMatchObject({ status: "PENDING", holdExpiresAt: null });

    const second = (await book("14:00")).body.data.reference as string;
    await prompt(second, "ws_2");
    await endHold(second, 6 * 60_000);
    expect(await service.releaseExpired(() => Promise.reject(new Error("no answer")))).toHaveLength(1);
  });

  it("a late payment brings the booking back when its time is still free", async () => {
    const { reference } = (await book()).body.data;
    await prompt(reference, "ws_late");
    await endHold(reference, 6 * 60_000);
    await service.releaseExpired();
    expect((await load(reference)).status).toBe("CANCELLED");
    expect(await pay("ws_late")).toMatchObject({ change: "PAID" });
    expect(await load(reference)).toMatchObject({ status: "PENDING", holdExpiresAt: null });
    expect((await book("10:00", { phone: "0722000000" })).status).toBe(409);
  });

  it("a late payment on a prompt M-Pesa never confirmed also brings it back", async () => {
    const { reference } = (await book()).body.data;
    const deposit = (await load(reference)).payments.find((p) => p.kind === "DEPOSIT")!;
    const { id: attemptId } = await prisma.paymentTransaction.create({ data: { paymentId: deposit.id, attemptNumber: 1 } });
    await endHold(reference);
    await service.releaseExpired();
    expect((await load(reference)).status).toBe("CANCELLED");
    expect(await recordPaymentResult(prisma, {
      checkoutRequestId: "ws_unconfirmed", attemptId, outcome: "SUCCESS", resultCode: 0, resultDesc: "ok", amountKes: 751, receiptNumber: "RLATE",
    })).toMatchObject({ change: "PAID" });
    expect(await load(reference)).toMatchObject({ status: "PENDING", holdExpiresAt: null });
  });

  it("a late payment for a taken time goes to review, never to a double booking", async () => {
    const { reference } = (await book()).body.data;
    await prompt(reference, "ws_late");
    await endHold(reference, 6 * 60_000);
    expect((await book("10:00", { phone: "0722000000" })).status).toBe(201);
    expect(await pay("ws_late")).toMatchObject({ change: "REVIEW", reason: "Paid too late, and the time was already taken" });
    expect(await load(reference)).toMatchObject({ status: "CANCELLED", paymentStatus: "IN_REVIEW" });
    expect(await prisma.calendarEntry.count({ where: { isActive: true } })).toBe(1);
  });

  it("paying at the very moment the time is freed never loses money or the booking", async () => {
    for (let i = 0; i < 8; i++) {
      const { reference } = (await book(`${10 + i}:00`.replace("17:00", "17:30"), { phone: `07220000${10 + i}` })).body.data;
      await prompt(reference, `ws_race_${i}`);
      await endHold(reference, 6 * 60_000);
      await Promise.all([service.releaseExpired(), pay(`ws_race_${i}`)]);
      const saved = await load(reference);
      expect(saved.payments.find((p) => p.kind === "DEPOSIT")!.status).toBe("SUCCESS");
      expect(saved).toMatchObject({ status: "PENDING", holdExpiresAt: null });
      await service.cancel({ id: saved.id, actorType: "OWNER" });
    }
  });
});

describe("cancelling and refunds", () => {
  it("in time: the deposit is on the refund list until the owner pays it", async () => {
    const reference = await bookAndPay();
    expect((await mine(reference, "cancel")).body.data).toMatchObject({ status: "CANCELLED", refund: { amountKes: 751, isPaid: false }, deposit: { isKept: false } });
    const list = (status = "DUE") => request(app).get(`/api/v1/payments/refunds?status=${status}`).set(authHeader());
    const due = (await list()).body.data;
    expect(due).toMatchObject([{ amountKes: 751, reason: "The client cancelled", booking: { reference } }]);
    expect((await request(app).get("/api/v1/dashboard/stats").set(authHeader())).body.data).toMatchObject({ refundsDueCount: 1, refundsDueKes: 751 });
    expect((await request(app).get("/api/v1/payments/refunds").set(authHeader("RECEPTIONIST"))).status).toBe(403);
    expect(await prisma.notification.count({ where: { type: "REFUND_DUE" } })).toBe(1);

    const refund = () => request(app).post(`/api/v1/payments/${due[0].payment.id}/refund`).set(authHeader()).set("Idempotency-Key", crypto.randomUUID()).send({});
    expect((await refund()).status).toBe(200);
    expect((await refund()).status).toBe(409);
    expect((await list()).body.data).toEqual([]);
    expect((await list("PAID")).body.data).toHaveLength(1);
    expect((await load(reference)).paymentStatus).toBe("REFUNDED");
  });

  it("exactly on the limit is free; a moment later the deposit is kept", async () => {
    const [inTime, late] = [await bookAndPay("10:00"), await bookAndPay("14:00")];
    await prisma.booking.update({ where: { reference: inTime }, data: { freeCancelUntil: new Date(Date.now() + 5000) } });
    await prisma.booking.update({ where: { reference: late }, data: { freeCancelUntil: new Date(Date.now() - 1) } });
    const before = await request(app).get(`/api/v1/public/bookings/${late}?phone=${PHONE}`);
    expect(before.body.data).toMatchObject({ canChange: true, canReschedule: false, deposit: { lostIfCancelled: true } });
    expect((await mine(inTime, "cancel")).body.data.refund).toMatchObject({ amountKes: 751 });
    expect((await mine(late, "cancel")).body.data).toMatchObject({ refund: null, deposit: { isKept: true } });
    // The owner can still be kind.
    const kept = (await load(late)).payments.find((p) => p.kind === "DEPOSIT")!;
    await request(app).post(`/api/v1/payments/${kept.id}/refund`).set(authHeader()).set("Idempotency-Key", "kind").send({ reason: "Client was ill" });
    expect(await load(late)).toMatchObject({ depositKept: false, refunds: [{ status: "PAID", reason: "Client was ill" }] });
  });

  it("when the salon cancels, it is always a full refund, however late", async () => {
    const reference = await bookAndPay();
    const { id } = await prisma.booking.update({ where: { reference }, data: { freeCancelUntil: new Date(Date.now() - HOUR) } });
    await request(app).post(`/api/v1/bookings/${id}/cancel`).set(authHeader("RECEPTIONIST")).set("Idempotency-Key", "x").send({ reason: "Closed" });
    expect(await load(reference)).toMatchObject({ depositKept: false, refunds: [{ amountKes: 751, status: "DUE", reason: "The salon cancelled" }] });
  });

  it("clients can't reschedule online too late, and the free time moves with the visit", async () => {
    const reference = await bookAndPay();
    const to = fromNairobi(addDays(DATE, 1), "11:00");
    expect((await mine(reference, "reschedule", { appointmentAt: to.toISOString() })).status).toBe(200);
    expect((await load(reference)).freeCancelUntil).toEqual(new Date(to.getTime() - 24 * HOUR));
    await prisma.booking.update({ where: { reference }, data: { freeCancelUntil: new Date(Date.now() - 1) } });
    expect((await mine(reference, "reschedule", { appointmentAt: fromNairobi(DATE, "15:00").toISOString() })).body.error.code).toBe("TOO_LATE_TO_RESCHEDULE");
  });

  it("a no-show keeps the deposit, but only after 30 minutes", async () => {
    const reference = await bookAndPay();
    const { id } = await load(reference);
    const missed = () => request(app).post(`/api/v1/bookings/${id}/no-show`).set(authHeader()).set("Idempotency-Key", crypto.randomUUID()).send({});
    const started = (minutes: number) => moveTo(id, new Date(Date.now() - minutes * 60_000), "APPROVED");
    await started(20);
    expect((await missed()).status).toBe(422);
    await started(31);
    expect((await missed()).body.data).toMatchObject({ status: "NO_SHOW", depositKept: true, paymentStatus: "SUCCESS" });
    expect((await load(reference)).refunds).toEqual([]);
  });
});

describe("telling people", () => {
  it("counts only opening hours while a paid booking waits, and alerts once", async () => {
    const week = Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, openTime: "08:00", closeTime: "19:00", isActive: dayOfWeek !== 0 }));
    // Saturday 18:30 to Monday 08:45: 30 minutes, a closed Sunday, then 45.
    expect(openMinutesBetween(fromNairobi("2027-01-16", "18:30"), fromNairobi("2027-01-18", "08:45"), week)).toBe(75);

    const reference = await bookAndPay();
    const { id } = await load(reference);
    await prisma.payment.updateMany({ where: { bookingId: id, kind: "DEPOSIT" }, data: { completedAt: fromNairobi(DATE, "08:00") } });
    await moveTo(id, fromNairobi(DATE, "18:00"));
    expect(await claimLateApprovals(prisma, fromNairobi(DATE, "09:59"))).toEqual([]);
    expect(await claimLateApprovals(prisma, fromNairobi(DATE, "10:00"))).toEqual([id]);
    expect(await claimLateApprovals(prisma, fromNairobi(DATE, "12:00"))).toEqual([]);
  });

  it("sends one SMS per delay, only on the day", async () => {
    const { id } = await createBooking({ status: "APPROVED", appointmentAt: fromNairobi(DATE, "15:00") });
    const delay = (minutes: number) => request(app).post(`/api/v1/bookings/${id}/delay`).set(authHeader("RECEPTIONIST")).set("Idempotency-Key", crypto.randomUUID()).send({ minutes });
    expect((await delay(20)).body.error.code).toBe("NOT_TODAY");
    await moveTo(id, new Date());
    for (const minutes of [20, 20, 40]) expect((await delay(minutes)).status).toBe(200);
    const sent = await prisma.notification.findMany({ where: { type: "BOOKING_DELAYED", channel: "SMS" } });
    expect(sent).toHaveLength(2);
    expect((await delay(2)).status).toBe(400);
  });

  it("colleagues don't see payments, refunds or accepted rules", async () => {
    await bookAndPay();
    const list = await request(app).get("/api/v1/bookings").set(authHeader("STAFF"));
    expect(list.body.data[0]).toMatchObject({ limited: true, refunds: [], acceptedPolicy: null });
    expect(JSON.stringify(list.body.data[0])).not.toContain("254712345678");
  });
});

describe("pedicure chairs", () => {
  it("50 people at once never get more than the 2 chairs", async () => {
    await patchSettings({ depositsEnabled: false, pedicureChairs: 2 });
    await prisma.nailService.update({ where: { id: serviceId }, data: { category: "PEDICURE" } });
    for (let i = 0; i < 5; i++) {
      await prisma.technician.create({
        data: {
          name: `Tech ${i}`, skills: { create: { serviceId } },
          workingHours: { create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startTime: "08:00", endTime: "19:00" })) },
        },
      });
    }
    const customerId = "00000000-0000-4000-8000-000000000002";
    const results = await Promise.allSettled(Array.from({ length: 50 }, () =>
      service.create({ customerId, serviceIds: [serviceId], appointmentAt: fromNairobi(DATE, "10:00").toISOString(), actorType: "CUSTOMER" })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    const slots = (await request(app).get(`/api/v1/public/slots/availability?serviceIds=${serviceId}&date=${DATE}`)).body.data.slots as Array<{ time: string; available: boolean }>;
    expect(slots.find((s) => s.time === "10:30")?.available ?? false).toBe(false);
    expect(slots.find((s) => s.time === "11:15")!.available).toBe(true);
  });
});

describe("offered times", () => {
  it("marks the best-fitting ones, hides none, and staff can book sooner than clients", async () => {
    await patchSettings({ depositsEnabled: false });
    await createBooking({ appointmentAt: fromNairobi(DATE, "12:00"), status: "APPROVED" });
    const slots = (await request(app).get(`/api/v1/public/slots/availability?serviceIds=${serviceId}&date=${DATE}&technicianId=${TECHNICIAN_ID}`)).body.data.slots as
      Array<{ time: string; available: boolean; suggested: boolean }>;
    expect(slots.filter((s) => s.suggested).map((s) => s.time)).toEqual(["08:00", "10:45", "13:00", "17:45"]);
    expect(slots.find((s) => s.time === "09:15")).toMatchObject({ available: true, suggested: false });

    const soon = new Date(Math.ceil(Date.now() / 900_000) * 900_000 + 900_000).toISOString();
    expect((await book("10:00", { appointmentAt: soon })).body.error).toMatchObject({ message: "Pick a time at least 2 hours from now" });
  });
});

describe("what staff screens show", () => {
  const get = (path: string) => request(app).get(`/api/v1${path}`).set(authHeader());

  it("keeps bookings that wait for a deposit apart from the ones to approve", async () => {
    const paid = await bookAndPay("10:00");
    const { reference: unpaid } = (await book("14:00", { phone: "0722000111" })).body.data as { reference: string };
    const references = async (query: string) => ((await get(`/bookings?${query}`)).body.data as Array<{ reference: string }>).map((b) => b.reference);
    expect(await references("status=PENDING&awaitingDeposit=false")).toEqual([paid]);
    expect(await references("awaitingDeposit=true")).toEqual([unpaid]);
    expect((await references("status=PENDING")).sort()).toEqual([paid, unpaid].sort());
    expect((await get("/bookings?awaitingDeposit=maybe")).status).toBe(400);

    const day = (await get(`/calendar?date=${DATE}`)).body.data as { technicians: Array<{ entries: Array<{ booking: { reference: string } }> }> };
    const flags = Object.fromEntries(day.technicians.flatMap((t) => t.entries).map(({ booking }) => [booking.reference, booking]));
    expect(flags[paid]).toMatchObject({ depositPaid: true, awaitingDeposit: false });
    expect(flags[unpaid]).toMatchObject({ depositPaid: false, awaitingDeposit: true });
  });

  it("lists deposits on their own", async () => {
    await bookAndPay();
    const { body } = await get("/payments?kind=DEPOSIT&status=SUCCESS");
    expect(body.data).toMatchObject([{ kind: "DEPOSIT", amountKes: 751 }]);
    expect((await get("/payments?kind=BALANCE&status=SUCCESS")).body.data).toEqual([]);
  });
});
