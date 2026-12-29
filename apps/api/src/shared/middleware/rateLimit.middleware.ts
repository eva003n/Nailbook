import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import {logger} from "../lib/logger.js"
import { rateLimitStore } from "../lib/redis.js";

const rateLimitLogger = logger.child({module: "rate limiter"})

// scoped per limiter so no two limiters can ever produce the same key for a request
const ipKey = (scope: string) => (req: Request): string =>
  `${scope}:${ipKeyGenerator(req.ip ?? "unknown")}`;

/**
 * Global rate limiter: 2000 requests per 15 minutes per IP.
 * All staff on the salon's Wi-Fi share one IP, and a page makes several requests.
 * Login, public, booking and payment requests have stricter limits below.
 */
export const globalRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2000,
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("global"),
  keyGenerator: ipKey("global"),
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please wait before retrying.",
      details: { retryAfterSeconds: 60 },
    },
  },
  logger: rateLimitLogger,
});

/**
 * Login rate limiter: 10 requests per 15 minutes per IP.
 */
export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("login"),
  keyGenerator: ipKey("login"),
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please wait before retrying.",
      details: { retryAfterSeconds: 60 },
    },
  },
  logger: rateLimitLogger,
});

/**
 * One-time password links: 20 tries per 15 minutes per IP.
 */
export const loginLinkRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("login-link"),
  keyGenerator: ipKey("login-link"),
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many tries. Please wait a few minutes.",
      details: { retryAfterSeconds: 60 },
    },
  },
  logger: rateLimitLogger,
});

/**
 * Refresh rate limiter: 20 requests per 15 minutes.
 */
export const refreshRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("refresh"),
  keyGenerator: ipKey("refresh"),
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please wait before retrying.",
      details: { retryAfterSeconds: 60 },
    },
  },
  logger: rateLimitLogger,
});

/**
 * Finding a client by phone number: 30 per 15 minutes per person, so nobody
 * can work out who the clients are by trying numbers.
 */
export const clientLookupRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("client-lookup"),
  keyGenerator: (req: Request): string => `client-lookup:${req.user.userId}`,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many searches. Please wait a few minutes.",
      details: { retryAfterSeconds: 60 },
    },
  },
  logger: rateLimitLogger,
});

/**
 * STK Push rate limiter: 5 requests per 5 minutes per booking.
 */
export const stkPushRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // per 5 minutes
  max: 3, // attempts
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("stk-push"),
  // body is not validated yet at this point, so fall back to IP when bookingId is missing
  keyGenerator: (req: Request): string => {
    const bookingId: unknown = req.body?.bookingId;
    return typeof bookingId === "string" && bookingId
      ? `stk-push:${bookingId}`
      : ipKey("stk-push")(req);
  },
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please wait before retrying.",
      details: { retryAfterSeconds: 60 },
    },
  },
  logger: rateLimitLogger,
});

/**
 * Public website rate limiter: 300 requests per 15 minutes per IP
 * (services, availability and booking-status lookups).
 */
export const publicRateLimit = rateLimit({
  // Generous, because many phones share one address on Kenyan mobile networks,
  // and one booking needs several availability checks.
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("public"),
  keyGenerator: ipKey("public"),
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please wait before retrying.",
      details: { retryAfterSeconds: 60 },
    },
  },
  logger: rateLimitLogger,
});

/**
 * Public booking creation: 10 bookings per hour per IP, to stop slot squatting.
 */
export const publicBookingRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("public-booking"),
  keyGenerator: ipKey("public-booking"),
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many booking attempts. Please try again later or call the salon.",
      details: { retryAfterSeconds: 3600 },
    },
  },
  logger: rateLimitLogger,
});

/**
 * M-Pesa webhook rate limiter: 500 requests per minute.
 */
export const webhookRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: true,
  store: rateLimitStore("webhook"),
  keyGenerator: ipKey("webhook"),
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please wait before retrying.",
      details: { retryAfterSeconds: 60 },
    },
  },
  logger: rateLimitLogger,
});