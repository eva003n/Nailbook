import { createHash, createHmac, randomBytes } from "node:crypto";

// prehash(pepper + password) -< KDF
export function getPrehash(secret: string | undefined, password: string) {
  if (!secret || secret.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(secret)) {
    throw new Error("PASSWORD_PEPPER must be a non-empty hex string");
  }
  const pepper = Buffer.from(secret, "utf-8");
  // base64 keeps the digest bcrypt-safe (no NUL bytes, 44 chars < 72-byte limit)
  return createHmac("sha256", pepper).update(password, "utf-8").digest("base64");
}

export const LOGIN_LINK_HOURS = 48;

export const hashLoginToken = (token: string): string => createHash("sha256").update(token).digest("hex");

/** A one-time link for choosing a password. Show the token once and save only `data`. */
export function newLoginLink(now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    data: { loginLinkHash: hashLoginToken(token), loginLinkExpiresAt: new Date(now.getTime() + LOGIN_LINK_HOURS * 3_600_000) },
  };
}

/** After the #, so the token never reaches a server log. */
export const loginLinkUrl = (webUrl: string, token: string): string => `${webUrl.replace(/\/+$/, "")}/admin/set-password#${token}`;

/**
 * Phone number utilities for SMS and M-Pesa.
 * Kenya numbers are normalized to E.164 format (+2547...).
 */

/**
 * Normalize a Kenyan phone number to E.164 format.
 *
 * Accepts:
 *   - "0712345678"   → "254712345678"
 *   - "+254712345678" → "254712345678"
 *   - "254712345678"  → "254712345678"
 *   - "712345678"     → "254712345678"
 *   - "07 123 45678"  → "254712345678"
 *
 * Returns the input if already valid, throws if invalid.
 */
export function normalizeKenyanPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");

  if (digits.length === 9 && /^[17]/.test(digits)) {
    return `254${digits}`;
  }

  if (digits.length === 10 && /^0[17]/.test(digits)) {
    return `254${digits.slice(1)}`;
  }

  if (digits.length === 12 && digits.startsWith("254")) {
    return `${digits}`;
  }

  if (raw.startsWith("+") && digits.length === 12 && digits.startsWith("254")) {
    return digits;
  }

  throw new Error(
    `Invalid Kenyan phone number: "${raw}". Expected format: 07XXXXXXXX, 2547XXXXXXXX, or +2547XXXXXXXX`,
  );
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}

export function maskKenyanPhone(phone: string) {
  // Remove all non-digit characters
  const digits = phone.replace(/\D/g, '');

  if (digits.length < 9) return phone; // Invalid number

  // Extract the trailing 9 digits (handles 2547... or 07...)
  const lastNine = digits.slice(-9);
  const countryCode = digits.slice(0, -9);

  // Mask the middle digits and show the last 2
  const masked = lastNine.slice(0, 3) + '***' + lastNine.slice(6);

  return countryCode && countryCode !== "0" ? `+${countryCode}${masked}` : `0${masked}`;
}

export * from "./time.js";
