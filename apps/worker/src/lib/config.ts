/**
 * Worker config — validates the env vars the background worker process needs.
 *
 * Runs inside Docker, so env vars are injected directly into process.env.
 * In development only, ./.env is loaded via dotenv.
 */

const isDevelopment = (process.env.NODE_ENV || "development") === "development";

if (isDevelopment) {
  const { config } = await import("dotenv");
  config({
    path: "./.env",
  });
}

import { z } from "zod";

const schema = z.object({
  APP_NAME: z.string().default("Nailbook"),
  NODE_ENV: z
    .enum(["development", "staging", "production"])
    .default("development"),
  // Redis (required for BullMQ)
  REDIS_URL: z.string().min(1, "REDIS_URL is required"),
  // Database (required for Prisma)
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  // Shown in messages to clients
  SALON_NAME: z.string().default("Nailbook"),
  WEB_URL: z.string().default(""),

  // SMS reminders (Africa's Talking) — optional; without them reminders are marked as not sent
  AT_USERNAME: z.string().default(""),
  AT_API_KEY: z.string().default(""),
  AT_SENDER_ID: z.string().default(""),

  // Daraja / M-Pesa (required for STK push + verification)
  DARAJA_CONSUMER_KEY: z.string().min(1, "DARAJA_CONSUMER_KEY is required"),
  DARAJA_CONSUMER_SECRET: z
    .string()
    .min(1, "DARAJA_CONSUMER_SECRET is required"),
  DARAJA_SHORTCODE: z.string().min(1, "DARAJA_SHORTCODE is required"),
  DARAJA_PASSKEY: z.string().min(1, "DARAJA_PASSKEY is required"),
  DARAJA_STK_PUSH_URL: z.string().min(1, "DARAJA_STK_PUSH_URL is required"),
  DARAJA_STK_QUERY_URL: z.string().min(1, "DARAJA_STK_QUERY_URL is required"),
  DARAJA_CALLBACK_URL: z.string().default(""),
  DARAJA_BASE_URL: z.url("DARAJA_BASE_URL is required"),
  // Email (Resend) — optional; without both, emails are marked as not sent
  RESEND_API_KEY: z.string().default(""),
  /** e.g. "Nailbook <bookings@example.com>", on a domain verified with Resend */
  EMAIL_FROM: z.string().default(""),
  // Web Push (admin notifications) — optional; push is skipped when unset
  VAPID_SUBJECT: z.string().default(""),
  VAPID_PUBLIC_KEY: z.string().default(""),
  VAPID_PRIVATE_KEY: z.string().default(""),
  LOG_LEVEL: z.string().default("info"),
  LOGTAIL_INGESTION_HOST: z.string().default(""),
  LOGTAIL_SOURCE_TOKEN: z.string().default(""),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "❌ Worker — invalid environment variables:",
    parsed.error.flatten().fieldErrors,
  );
  throw new Error("Invalid environment variables for worker.");
}

export const _config = parsed.data;
export type Config = z.infer<typeof schema>;
