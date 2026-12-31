import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {hash} from "bcrypt";
import { getPrehash, LOGIN_LINK_HOURS, loginLinkUrl, newLoginLink } from "../src/utils/index"
import { loadEnv } from "./load-env";

const isDevelopment = (await loadEnv()) === "development";
if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first");

/**
 * Sample logins have published passwords, so they need proof that this is a developer's computer:
 * NODE_ENV must say "development" (not set doesn't count, because production Docker doesn't set it)
 * and the database must be local. "postgres" is the database in docker-compose.dev.yml.
 */
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "postgres"];
const isLocalDatabase =
  URL.canParse(process.env.DATABASE_URL) && LOCAL_HOSTS.includes(new URL(process.env.DATABASE_URL).hostname);
const isDeveloperComputer = process.env.NODE_ENV === "development" && isLocalDatabase;

const SALT_ROUNDS = 12;
let dbOptions: Record<string, unknown> = {};
if (isDevelopment) {
  dbOptions = {
    connectionString: process.env.DATABASE_URL,
  };
} else {
  dbOptions = {
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  };
}

const adapter = new PrismaPg(dbOptions);
const prisma = new PrismaClient({ adapter });

// ============================================
// Seed data
// ============================================

/** Only for a developer's computer. See isDeveloperComputer. */

const sampleUsers = [
  {
    email: "wanny@nailbook.com",
    name: "owner",
    password: "Admin123!",
    role: "OWNER" as const,
  },
];

const services = [
  // --- MANICURE ---
  {
    name: "Plain Full Manicure",
    description: "Basic manicure service ",
    durationMinutes: 60,
    priceKes: 1000,
    category: "MANICURE" as const,
    sortOrder: 1,
  },
  {
    name: "Gel Polish Application",
    description: "Application of gel polish on natural nails.",
    durationMinutes: 75,
    priceKes: 2000,
    category: "MANICURE" as const,
    sortOrder: 2,
  },
  {
    name: "Gel + Full Manicure",
    description: "Full manicure finished with gel polish.",
    durationMinutes: 90,
    priceKes: 2500,
    category: "MANICURE" as const,
    sortOrder: 3,
  },

  // --- ENHANCEMENTS ---
  {
    name: "Overlay + Gel",
    description: "Overlay enhancement finished with gel polish.",
    durationMinutes: 150,
    priceKes: 3500,
    category: "ENHANCEMENTS" as const,
    sortOrder: 4,
  },
  {
    name: "Overlay Refill",
    description: "Refill and maintenance for existing overlays.",
    durationMinutes: 150,
    priceKes: 3000,
    category: "ENHANCEMENTS" as const,
    sortOrder: 5,
  },
  {
    name: "Overlay Ombre",
    description: "Overlay enhancement with an ombre finish.",
    durationMinutes: 165,
    priceKes: 4000,
    category: "ENHANCEMENTS" as const,
    sortOrder: 6,
  },
  {
    name: "Overlay Ombre Refill",
    description: "Refill for existing ombre overlays.",
    durationMinutes: 165,
    priceKes: 3500,
    category: "ENHANCEMENTS" as const,
    sortOrder: 7,
  },

  // --- PEDICURE ---
  {
    name: "Plain Pedicure",
    description: "Basic pedicure service.",
    durationMinutes: 75,
    priceKes: 1000,
    category: "PEDICURE" as const,
    sortOrder: 8,
  },
  {
    name: "Pedicure + Polish",
    description: "Pedicure finished with regular nail polish.",
    durationMinutes: 90,
    priceKes: 1500,
    category: "PEDICURE" as const,
    sortOrder: 9,
  },
  {
    name: "Pedicure + Gel",
    description: "Pedicure finished with gel polish.",
    durationMinutes: 120,
    priceKes: 2500,
    category: "PEDICURE" as const,
    sortOrder: 10,
  },

  // --- REMOVAL ---
  {
    name: "Acrylic Soak Off",
    description: "Safe removal of acrylic nail enhancements.",
    durationMinutes: 60,
    priceKes: 500,
    category: "REMOVAL" as const,
    sortOrder: 11,
  },
];

const businessHours = [
  { dayOfWeek: 0, openTime: "07:00", closeTime: "19:00", isActive: false }, // Sunday - closed
  { dayOfWeek: 1, openTime: "07:00", closeTime: "19:00", isActive: true }, // Monday
  { dayOfWeek: 2, openTime: "07:00", closeTime: "19:00", isActive: true }, // Tuesday
  { dayOfWeek: 3, openTime: "07:00", closeTime: "19:00", isActive: true }, // Wednesday
  { dayOfWeek: 4, openTime: "07:00", closeTime: "19:00", isActive: true }, // Thursday
  { dayOfWeek: 5, openTime: "07:00", closeTime: "19:00", isActive: true }, // Friday
  { dayOfWeek: 6, openTime: "07:00", closeTime: "19:00", isActive: true }, // Saturday
];

/** Sample technicians for development. Anywhere else, the owner enters the real ones in Settings. */
const technicians = isDeveloperComputer ? ["Aisha", "Njeri", "Mercy"] : ["Main technician"];


// ============================================
// Seed functions
// ============================================

/** Prints a one-time link where the owner chooses a password, so nobody who installs the app ever knows it. */
async function printOwnerLink(owner: { id: string; email: string }) {
  const { token, data } = newLoginLink();
  await prisma.user.update({ where: { id: owner.id }, data });
  const webUrl = process.env.WEB_URL?.trim() || "https://YOUR-WEBSITE";
  console.log(`  🔑 Send this link to ${owner.email}. It works once, for ${LOGIN_LINK_HOURS} hours, and replaces any earlier one:`);
  console.log(`     ${loginLinkUrl(webUrl, token)}`);
}

/** Creates the salon's owner from OWNER_EMAIL, once. Until they choose a password, each run prints a new link. */
async function seedOwner() {
  const owners = await prisma.user.findMany({
    where: { role: "OWNER", deletedAt: null }, select: { id: true, email: true, passwordHash: true },
  });
  if (owners.some((o) => o.passwordHash)) return;
  if (owners[0]) return printOwnerLink(owners[0]);

  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!email) {
    console.warn("  ⚠️  There is no owner yet, so nobody can log in. Set OWNER_EMAIL and run this again.");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("OWNER_EMAIL must be an email address");
  if (sampleUsers.some((u) => u.email === email)) throw new Error("OWNER_EMAIL can't be a sample one");
  await printOwnerLink(await prisma.user.create({ data: { email, name: process.env.OWNER_NAME?.trim() || "Owner", role: "OWNER" } }));
}

/** `db:owner-link`: for an owner who forgot their password. Needs access to the server, so staff can't do it. */
async function resetOwner() {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const owners = await prisma.user.findMany({
    where: { role: "OWNER", deletedAt: null, isActive: true, ...(email ? { email } : {}) }, select: { id: true, email: true },
  });
  if (owners.length !== 1 || !owners[0]) throw new Error(`Found ${owners.length} owners. Set OWNER_EMAIL to the one who needs a link`);
  await printOwnerLink(owners[0]);
}

async function warnAboutSamples() {
  console.log("  Not a developer's computer, so no sample logins.");

  const leftOver = await prisma.user.findMany({
    where: { email: { in: sampleUsers.map((u) => u.email) }, deletedAt: null },
    select: { email: true },
  });
  if (leftOver.length > 0) {
    console.warn(`  ⚠️  Sample logins with known passwords exist here: ${leftOver.map((u) => u.email).join(", ")}. Change their passwords or remove them.`);
  }

}

async function seedUsers() {
  console.log("\n--- Users ---");

  if (!isDeveloperComputer) {
    await warnAboutSamples();
    return seedOwner();
  }

  for (const user of sampleUsers) {
    const existing = await prisma.user.findUnique({
      where: { email: user.email },
    });
    if (existing) {
      console.log(`  ⏭  User ${user.email} already exists, skipping.`);
      continue;
    }

    const prehashedPassword = getPrehash(process.env.PASSWORD_PEPPER as string, user.password);
    const passwordHash = await hash(prehashedPassword, SALT_ROUNDS);
    await prisma.user.create({
      data: {
        email: user.email,
        name: user.name,
        passwordHash,
        role: user.role,
      },
    });
    console.log(`  ✅ Created ${user.role}: ${user.name} (${user.email})`);
  }
}

async function seedServices() {
  console.log("\n--- Services ---");
  for (const svc of services) {
    const existing = await prisma.nailService.findFirst({
      where: { name: svc.name, deletedAt: null },
    });
    if (existing) {
      console.log(`  ⏭  Service "${svc.name}" already exists, skipping.`);
      continue;
    }

    await prisma.nailService.create({
      data: {
        name: svc.name,
        description: svc.description,
        durationMinutes: svc.durationMinutes,
        priceKes: svc.priceKes,
        category: svc.category,
        sortOrder: svc.sortOrder,
      },
    });
    console.log(`  ✅ Created service: ${svc.name}`);
  }
}

/** Fills in missing days only. Saved hours belong to the owner, who changes them in Settings. */
async function seedBusinessHours() {
  console.log("\n--- Business Hours ---");
  for (const bh of businessHours) {
    const existing = await prisma.businessHours.findUnique({
      where: { dayOfWeek: bh.dayOfWeek },
    });
    if (existing) {
      console.log(`  ⏭  Day ${bh.dayOfWeek} already has hours, skipping.`);
      continue;
    }

    await prisma.businessHours.create({
      data: {
        dayOfWeek: bh.dayOfWeek,
        openTime: bh.openTime,
        closeTime: bh.closeTime,
        isActive: bh.isActive,
      },
    });
    const dayName = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ][bh.dayOfWeek];
    console.log(
      `  ✅ Created business hours: ${dayName} (${bh.openTime} - ${bh.closeTime})`,
    );
  }
}

/** Without a technician nobody can be booked, so an empty salon gets some. */
async function seedTechnicians() {
  console.log("\n--- Technicians ---");
  if ((await prisma.technician.count()) > 0) {
    console.log("  ⏭  Technicians already exist, skipping.");
    return;
  }
  const services = await prisma.nailService.findMany({ where: { deletedAt: null }, select: { id: true } });
  const staff = await prisma.user.findFirst({ where: { role: "STAFF", deletedAt: null } });
  for (const [sortOrder, name] of technicians.entries()) {
    await prisma.technician.create({
      data: {
        name,
        sortOrder,
        // The sample staff login belongs to the first technician.
        userId: isDeveloperComputer && sortOrder === 0 ? (staff?.id ?? null) : null,
        skills: { create: services.map((s) => ({ serviceId: s.id })) },
        workingHours: {
          create: businessHours.map((h) => ({
            dayOfWeek: h.dayOfWeek, startTime: h.openTime, endTime: h.closeTime, isWorking: h.isActive,
            ...(isDeveloperComputer ? { breakStart: `1${2 + sortOrder}:00`, breakEnd: `1${3 + sortOrder}:00` } : {}),
          })),
        },
      },
    });
    console.log(`  ✅ Created technician: ${name}`);
  }
}

async function main() {
  console.log("🌱 Seeding database...\n");

  let usersFailed = false;
  try {
    await seedUsers();
  } catch (err) {
    usersFailed = true;
    console.error("❌ Users seeding failed:", err);
  }

  try {
    await seedServices();
  } catch (err) {
    console.error("❌ Services seeding failed:", err);
  }

  try {
    await seedBusinessHours();
  } catch (err) {
    console.error("❌ Business hours seeding failed:", err);
  }

  try {
    await seedTechnicians();
  } catch (err) {
    console.error("❌ Technicians seeding failed:", err);
  }

  if (usersFailed) {
    const hint = isDevelopment && !isLocalDatabase
      ? " This database isn't on your computer, but NODE_ENV isn't set to production, so the connection isn't encrypted and most hosts refuse it. Set NODE_ENV=production in .env and run this again."
      : "";
    throw new Error(`No logins were created. See the error above.${hint}`);
  }
  console.log("\n🎉 Database seeded successfully!");
}

(process.argv[2] === "owner-link" ? resetOwner() : main())
  .catch((err) => {
    console.error("❌ Seeding failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
