// apps/api/src/test/setup.ts
import dotenv from "dotenv";
import { afterAll, afterEach, vi } from "vitest";

// Vitest forces NODE_ENV=test in the process — `override: true` ensures
// .env.test values win (dotenv does not overwrite existing vars by default).
dotenv.config({ path: ".env.test", override: true });

// Fail the test suite loudly on unhandled rejections
// instead of letting them fail silently
process.on("unhandledRejection", (reason) => {
  throw reason;
});

/** The tests empty the database and Redis, so refuse anything that isn't clearly a test setup. */
function assertTestDatabase(): void {
  const database = new URL(process.env.DATABASE_URL ?? "postgresql://unset/unset").pathname.slice(1);
  if (!database.includes("test")) throw new Error(`Refusing to empty "${database}": the test database name must contain "test"`);

  // Number 0 is what the app itself uses. In CI, Redis is made for the tests only.
  const redisNumber = new URL(process.env.REDIS_URL ?? "redis://unset").pathname.slice(1);
  if (!process.env.CI && ["", "0"].includes(redisNumber)) {
    throw new Error("Refusing to empty the app's own Redis: REDIS_URL in .env.test must end in another number, such as /1");
  }
}

/**
 * Truncate all application tables before a test run.
 *
 * TESTING.md §4.5: never rely on test order to leave the DB in a needed
 * state. Call `resetDb()` in `beforeEach` of integration tests.
 *
 * NOTE: `prisma` is imported lazily via dynamic import so unit-only
 * test files (which never touch the DB) don't pay the connection cost.
 */
export async function resetDb(): Promise<void> {
  assertTestDatabase();

  const { prisma } = await import("../src/shared/lib/prisma.js");

  // Order matters — child tables first, then parents (FK constraints).
  const tables = [
    "walk_in_services",
    "walk_ins",
    "refunds",
    "accepted_policies",
    "time_off_requests",
    "technician_day_changes",
    "salon_settings",
    "payment_transactions",
    "payments",
    "booking_services",
    "booking_status_history",
    "notifications",
    "notification_subscriptions",
    "push_subscriptions",
    "audit_logs",
    "calendar_entries",
    "technician_working_hours",
    "technician_skills",
    "technicians",
    "bookings",
    "customers",
    "nail_services",
    "users",
    "business_hours",
  ];

  // One statement, so parallel truncates can't deadlock on shared foreign keys.
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`,
  );
}

/**
 * Reset Redis between tests — wipes the dedicated test DB (index 1).
 * Call in `beforeEach` of integration tests that rely on Redis state
 * (auth lockout counters, queues, SSE subscriber).
 *
 * Best-effort: if Redis is down there is nothing to flush, so failures
 * are swallowed to avoid breaking suites that don't need Redis state.
 */
export async function resetRedis(): Promise<void> {
  assertTestDatabase(); // outside the try, so a wrong setup is never ignored
  try {
    const { redis } = await import("../src/shared/lib/redis.js");
    await redis.flushdb();
  } catch {
    // ignore — Redis not available in this environment
  }
}

// Global mock hygiene (TESTING.md §3.4)
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

afterAll(async () => {
  // Best-effort close of the Prisma connection pool so the test process can exit.
  try {
    const { prisma } = await import("../src/shared/lib/prisma.js");
    await prisma.$disconnect();
  } catch {
    // ignore — some files may never have imported prisma
  }

  try {
    const { redis } = await import("../src/shared/lib/redis.js");
    redis.disconnect();
  } catch {
    // ignore
  }
});
