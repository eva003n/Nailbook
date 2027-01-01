/**
 * Worker config — validates the env vars the background worker process needs.
 *
 * Runs inside Docker, so env vars are injected directly into process.env.
 * In development only, ./.env.development is loaded via dotenv.
 */

const isDevelopment = (process.env.NODE_ENV || "development") === "development";

if (isDevelopment) {
  const { config } = await import("dotenv");
  config({
    path: "./.env.development",
  });
}

import { withoutBlanks } from "@nailbook/core";
import { z } from "zod";

/**
 * Hosts such as Render use a value exactly as pasted, while .env files drop quotes and
 * spaces around it. Without this, a quoted passkey works locally and fails when live.
 */
const asTyped = (env: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(env).map(([name, value]) => [name, value?.trim().replace(/^(["'])(.*)\1$/s, "$2").trim()]));

const required = (name: string) => z.string(`${name} is required`);

const schema = z.object({
  APP_NAME: z.string().default("Nailbook"),
  NODE_ENV: z
    .enum(["development", "staging", "production"])
    .default("development"),
  // Redis (required for BullMQ)
  REDIS_URL: required("REDIS_URL").regex(/^rediss?:\/\//, "REDIS_URL must start with redis:// or rediss://"),
  // Database (required for Prisma)
  DATABASE_URL: required("DATABASE_URL").regex(/^postgres(ql)?:\/\//, "DATABASE_URL must start with postgresql://"),

  // Shown in messages to clients
  SALON_NAME: z.string().default("Nailbook"),
  WEB_URL: z.string().default(""),

  // SMS reminders (Africa's Talking) — optional; without them reminders are marked as not sent
  AT_USERNAME: z.string().default(""),
  AT_API_KEY: z.string().default(""),
  AT_SENDER_ID: z.string().default(""),

  // Daraja / M-Pesa (required for STK push + verification)
  DARAJA_CONSUMER_KEY: required("DARAJA_CONSUMER_KEY"),
  DARAJA_CONSUMER_SECRET: required("DARAJA_CONSUMER_SECRET"),
  DARAJA_SHORTCODE: required("DARAJA_SHORTCODE").regex(/^\d+$/, "DARAJA_SHORTCODE must be only digits"),
  DARAJA_PASSKEY: required("DARAJA_PASSKEY"),
  DARAJA_CALLBACK_URL: z.url("DARAJA_CALLBACK_URL must be a full web address"),
  DARAJA_BASE_URL: z.url("DARAJA_BASE_URL must be a full web address"),
  // Email (Resend) — optional; without both, emails are marked as not sent
  RESEND_API_KEY: z.string().default(""),
  /** e.g. "Nailbook <bookings@example.com>", on a domain verified with Resend */
  EMAIL_FROM: z.string().default(""),
  // Web Push (admin notifications) — optional; push is skipped when unset
  VAPID_SUBJECT: z.string().default(""),
  VAPID_PUBLIC_KEY: z.string().default(""),
  VAPID_PRIVATE_KEY: z.string().default(""),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]).default("info"),
  LOGTAIL_INGESTION_HOST: z.string().default(""),
  LOGTAIL_SOURCE_TOKEN: z.string().default(""),
});

const parsed = schema.safeParse(withoutBlanks(asTyped(process.env)));

if (!parsed.success) {
  console.error(
    "❌ Worker — invalid environment variables:",
    parsed.error.flatten().fieldErrors,
  );
  throw new Error("Invalid environment variables for worker.");
}

export const _config = parsed.data;
export type Config = z.infer<typeof schema>;
