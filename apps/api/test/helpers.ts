// Integration test helpers (TESTING.md §4.3 / §4.5)
import { createHmac } from "node:crypto";
import { hash } from "bcrypt";
import { getPrehash } from "@nailbook/core";
import { createApp } from "../src/app.js";
import { resetDb, resetRedis } from "./setup.js";

/** Build a fresh Express app for Supertest — never binds a port. */
export function createTestApp() {
  return createApp();
}

/** Wipe DB + Redis. Call in `beforeEach` of every integration suite. */
export async function clearAll() {
  await Promise.all([resetDb(), resetRedis()]);
  await Promise.all([saveSession("OWNER"), saveSession("STAFF"), saveSession("RECEPTIONIST")]);
}

const OWNER_ID = "00000000-0000-4000-8000-000000000001";
type Role = "OWNER" | "STAFF" | "RECEPTIONIST";
const sessionId = (role: Role) => `test-${role.toLowerCase()}`;

/** The app signs people in with a server-side session, so tests need a real one. */
async function saveSession(role: Role, userId = OWNER_ID) {
  const { sessionStore } = await import("../src/shared/lib/redis.js");
  await new Promise<void>((resolve, reject) => {
    const session = {
      cookie: { originalMaxAge: 3_600_000, expires: new Date(Date.now() + 3_600_000), httpOnly: true, path: "/" },
      userId, role, authenticatedAt: Date.now(),
    };
    sessionStore.set(sessionId(role), session as never, (error?: unknown) => (error ? reject(error) : resolve()));
  });
}

/** Sign a JWT for test requests (bypasses login flow). */
export function signToken(overrides?: { userId?: string; email?: string; role?: string }) {
  const payload = {
    userId: overrides?.userId ?? "00000000-0000-4000-8000-000000000001",
    email: overrides?.email ?? "owner@test.com",
    role: overrides?.role ?? "OWNER",
  };
  return jwt.sign(payload, process.env.JWT_SECRET ?? "test-jwt-secret-secret-secret", {
    expiresIn: "1h",
  });
}

/** Signed-in session cookie for Supertest. Sessions are created by `clearAll()`. */
export function authHeader(role: Role = "OWNER") {
  const secret = (process.env.COOKIE_SECRET ?? "").split(",")[0]!;
  const signature = createHmac("sha256", secret).update(sessionId(role)).digest("base64").replace(/=+$/, "");
  return { Cookie: `user_session=${encodeURIComponent(`s:${sessionId(role)}.${signature}`)}` };
}

export const VALID_UUID = "3f0c5b2d-1a9e-4d8f-9c6e-2b7a1f3d5c8e";

/** Seed an OWNER user (developer account for auth integration). */
export async function createUser(overrides?: {
  id?: string;
  email?: string;
  passwordHash?: string;
  role?: "OWNER" | "STAFF";
}) {
  const { prisma } = await import("../src/shared/lib/prisma.js");
  return prisma.user.create({
    data: {
      id: overrides?.id ?? "00000000-0000-4000-8000-000000000001",
      email: overrides?.email ?? "owner@test.com",
      passwordHash: overrides?.passwordHash ?? (await hash(getPrehash(process.env.PASSWORD_PEPPER ?? "", "Admin123!"), 4)), // cheap rounds for tests
      name: "Test Owner",
      role: overrides?.role ?? "OWNER",
      isActive: true,
    },
  });
}

/** The dev password every seeded test user uses for login tests. */
export const TEST_PASSWORD = "Admin123!";

/** Seed a customer. */
export async function createCustomer(overrides?: { id?: string; phone?: string; name?: string }) {
  const { prisma } = await import("../src/shared/lib/prisma.js");
  return prisma.customer.create({
    data: {
      id: overrides?.id ?? "00000000-0000-4000-8000-000000000002",
      phone: overrides?.phone ?? "254712345678",
      name: overrides?.name ?? "Jane Wanjiku",
    },
  });
}

export const TECHNICIAN_ID = "00000000-0000-4000-8000-0000000000a1";

/** Seed a technician who works 08:00–19:00 every day and can do every service. */
export async function createTechnician(overrides?: {
  id?: string;
  name?: string;
  sortOrder?: number;
  breakStart?: string;
  breakEnd?: string;
}) {
  const { prisma } = await import("../src/shared/lib/prisma.js");
  const id = overrides?.id ?? TECHNICIAN_ID;
  const existing = await prisma.technician.findUnique({ where: { id } });
  if (existing) return existing;
  const services = await prisma.nailService.findMany({ select: { id: true } });
  return prisma.technician.create({
    data: {
      id,
      name: overrides?.name ?? "Aisha",
      sortOrder: overrides?.sortOrder ?? 0,
      skills: { create: services.map((s) => ({ serviceId: s.id })) },
      workingHours: {
        create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
          dayOfWeek, startTime: "08:00", endTime: "19:00",
          breakStart: overrides?.breakStart ?? null, breakEnd: overrides?.breakEnd ?? null,
        })),
      },
    },
  });
}

/** Make the signed-in STAFF user this technician. */
export async function linkStaffLogin(technicianId = TECHNICIAN_ID) {
  const { prisma } = await import("../src/shared/lib/prisma.js");
  await prisma.technician.update({ where: { id: technicianId }, data: { userId: OWNER_ID } });
}

/** Seed an active salon service that every technician can do. */
export async function createService(overrides?: {
  id?: string;
  name?: string;
  priceKes?: number;
  durationMinutes?: number;
}) {
  const { prisma } = await import("../src/shared/lib/prisma.js");
  await createTechnician();
  const technicians = await prisma.technician.findMany({ select: { id: true } });
  return prisma.nailService.create({
    data: {
      technicianSkills: { create: technicians.map((t) => ({ technicianId: t.id })) },
      id: overrides?.id ?? "00000000-0000-4000-8000-000000000003",
      name: overrides?.name ?? "Classic Manicure",
      priceKes: overrides?.priceKes ?? 1500,
      durationMinutes: overrides?.durationMinutes ?? 60,
      category: "MANICURE",
      isActive: true,
    },
  });
}

/** Seed business hours (open 08:00–19:00 every day) so booking creation passes. */
export async function createBusinessHours() {
  const { prisma } = await import("../src/shared/lib/prisma.js");
  for (let day = 0; day < 7; day++) {
    await prisma.businessHours.upsert({
      where: { dayOfWeek: day },
      update: {},
      create: { dayOfWeek: day, openTime: "08:00", closeTime: "19:00", isActive: true },
    });
  }
}

/** Seed a PENDING booking with its calendar entry. The database refuses one without the other. */
export async function createBooking(overrides?: {
  id?: string;
  customerId?: string;
  serviceId?: string;
  appointmentAt?: Date;
  status?: "PENDING" | "APPROVED" | "COMPLETED" | "NO_SHOW" | "CANCELLED" | "RESCHEDULED";
  priceKes?: number;
  technicianId?: string;
  paymentStatus?: "PENDING" | "SUCCESS" | "FAILED" | "EXPIRED";
}) {
  const { prisma } = await import("../src/shared/lib/prisma.js");
  const customerId = overrides?.customerId ?? "00000000-0000-4000-8000-000000000002";
  const serviceId = overrides?.serviceId ?? "00000000-0000-4000-8000-000000000003";
  const appointmentAt =
    overrides?.appointmentAt ??
    // Default: tomorrow 10:00 local-safe (stored as UTC)
    new Date(Date.now() + 24 * 60 * 60 * 1000);

  const technicianId = overrides?.technicianId ?? TECHNICIAN_ID;
  await createTechnician({ id: technicianId });
  const status = overrides?.status ?? "PENDING";
  const endsAt = new Date(appointmentAt.getTime() + 60 * 60 * 1000);

  return prisma.booking.create({
    data: {
      id: overrides?.id ?? "00000000-0000-4000-8000-000000000004",
      reference: `WN-${Date.now()}-${Math.floor(Math.random() * 99999)}`,
      customerId,
      appointmentAt,
      durationMinutes: 60,
      priceKes: overrides?.priceKes ?? 1500,
      status,
      paymentStatus: overrides?.paymentStatus ?? "PENDING",
      services: {
        create: [
          {
            serviceId,
            technicianId,
            serviceName: "Classic Manicure",
            price: 1500,
            durationMin: 60,
            position: 0,
          },
        ],
      },
      calendarEntries: {
        create: {
          technicianId, startsAt: appointmentAt, endsAt, busyUntil: endsAt,
          isActive: status !== "CANCELLED" && status !== "NO_SHOW",
        },
      },
      payments: {
        create: { amountKes: overrides?.priceKes ?? 1500, status: overrides?.paymentStatus ?? "PENDING" },
      },
    },
  });
}
