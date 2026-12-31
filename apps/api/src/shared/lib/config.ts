import "./env.js";
import { withoutBlanks } from "@nailbook/core";
import { z } from "zod";

/** Keep these the same as `.env.example`. The API won't start without the ones that have no default. */
const required = (name: string) => z.string(`${name} is required`);
const everyItem = (list: string, isValid: (item: string) => boolean) => list.split(",").every((item) => isValid(item.trim()));

const configSchema = z.object({
  BASE_URL: z.string().default(""),
  DATABASE_URL: required("DATABASE_URL").regex(/^postgres(ql)?:\/\//, "DATABASE_URL must start with postgresql://"),
  REDIS_URL: required("REDIS_URL").regex(/^rediss?:\/\//, "REDIS_URL must start with redis:// or rediss://"),
  /** Mixed into password hashes. Changing it breaks every existing password */
  PASSWORD_PEPPER: required("PASSWORD_PEPPER").regex(/^([0-9a-f]{2})+$/i, "PASSWORD_PEPPER must be hex, with an even number of characters"),
  /** One or more website addresses, separated by commas */
  CORS_ORIGIN: required("CORS_ORIGIN").refine(
    (list) => everyItem(list, (origin) => /^https?:\/\//.test(origin)),
    "Every address in CORS_ORIGIN must start with http:// or https://",
  ),
  /** Signs the login session cookie. Several can be separated by commas: the first signs, the rest still work */
  COOKIE_SECRET: required("COOKIE_SECRET").refine((list) => everyItem(list, Boolean), "COOKIE_SECRET has an empty item between commas"),
  SALON_NAME: z.string().default("Nailbook"),
  /** Website address used in links sent to clients */
  WEB_URL: z.string().default(""),
  APP_NAME: z.string().default("Nailbook"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]).default("info"),
  LOGTAIL_INGESTION_HOST: z.string().default(""),
  LOGTAIL_SOURCE_TOKEN: z.string().default(""),
  NODE_ENV: z
    .enum(["development", "staging", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8000),
});

export type Config = z.infer<typeof configSchema>;

const parsed = configSchema.safeParse(withoutBlanks(process.env));

if (!parsed.success) {
  console.error(
    JSON.stringify({
      event: "Env.error",
      message: "Invalid environment variables:",
      error: parsed.error.flatten().fieldErrors,
    }),
  );
  throw new Error("Invalid environment variables. Check server logs.");
}

export const _config: Config = parsed.data;
