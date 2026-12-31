import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { fromNairobi, nairobiDate } from "@nailbook/core";
import { prisma } from "../../../shared/lib/prisma.js";
import {
  authHeader,
  clearAll,
  createBooking,
  createBusinessHours,
  createCustomer,
  createService,
  createTestApp,
  createUser,
} from "../../../../test/helpers.js";

describe("dashboard routes — integration (TESTING.md §4.3)", () => {
  beforeEach(async () => {
    await clearAll();
    await createUser();
    await createBusinessHours();
  });

  const app = createTestApp();

  describe("GET /api/v1/dashboard/stats", () => {
    it("returns zeroed stats with no data", async () => {
      const res = await request(app)
        .get("/api/v1/dashboard/stats")
        .set(authHeader("OWNER"));

      expect(res.status).toBe(200);
      expect(res.body.data.todayBookingsCount).toBe(0);
      expect(res.body.data.pendingCount).toBe(0);
      expect(res.body.data.todayRevenueKes).toBe(0);
      expect(res.body.data.unpaidKes).toBe(0);
      expect(res.body.data.weekRevenueKes).toBe(0);
      expect(res.body.data.monthRevenueKes).toBe(0);
    });

    it("returns stats reflecting seeded bookings and payments", async () => {
      const customer = await createCustomer();
      const service = await createService();
      // A PENDING booking today
      // "Today" is the salon's day in Nairobi, whatever timezone the tests run in
      const today = fromNairobi(nairobiDate(), "12:00");
      await createBooking({
        customerId: customer.id,
        serviceId: service.id,
        appointmentAt: today,
        status: "PENDING",
        paymentStatus: "PENDING",
      });

      const res = await request(app)
        .get("/api/v1/dashboard/stats")
        .set(authHeader("OWNER"));

      expect(res.status).toBe(200);
      expect(res.body.data.todayBookingsCount).toBe(1);
      expect(res.body.data.pendingCount).toBe(1);
      expect(res.body.data.unpaidKes).toBe(1500);
    });

    it("counts today's cash apart from M-Pesa", async () => {
      const customer = await createCustomer();
      const service = await createService();
      for (const [hour, method, amountKes] of [[8, "CASH", 1000], [14, "MPESA", 2500]] as const) {
        const booking = await createBooking({ id: `00000000-0000-4000-8000-0000000001${String(hour).padStart(2, "0")}`, customerId: customer.id, serviceId: service.id, status: "APPROVED", paymentStatus: "SUCCESS", appointmentAt: new Date(Date.UTC(2030, 0, 7, hour)) });
        const paid = { status: "SUCCESS" as const, amountKes, completedAt: new Date(), metadata: { method } };
        await prisma.payment.upsert({
          where: { bookingId_kind: { bookingId: booking.id, kind: "FULL" } },
          update: paid,
          create: { bookingId: booking.id, ...paid },
        });
      }

      const res = await request(app).get("/api/v1/dashboard/stats").set(authHeader("OWNER"));

      expect(res.body.data.todayRevenueKes).toBe(3500);
      expect(res.body.data.todayCashKes).toBe(1000);
    });

    it("returns 401 without auth", async () => {
      const res = await request(app).get("/api/v1/dashboard/stats");
      expect(res.status).toBe(401);
    });
  });
});