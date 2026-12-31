import { z } from "zod";

/** The country code every phone field starts with */
export const COUNTRY_CODE = "+254";

/** A number written with another country's code */
const isForeign = (input: string) => /^\s*\+/.test(input) && !input.replace(/[^\d+]/g, "").startsWith(COUNTRY_CODE);

/** The digits after +254, however the number was typed. May be too few or too many. */
function localDigits(input: string): string {
  const hasPlus = /^\s*\+/.test(input);
  const digits = input.replace(/\D/g, "").replace(/^0+/, "");
  // Without a "+", 254 is only a country code when more follows than a local number holds
  return digits.startsWith("254") && (hasPlus || digits.length > 9) ? digits.slice(3).replace(/^0+/, "") : digits;
}

/** Any way of typing a Kenyan mobile number to 2547XXXXXXXX, or null. */
export function toKenyanPhone(input: string): string | null {
  const local = localDigits(input);
  return !isForeign(input) && /^[17]\d{8}$/.test(local) ? `254${local}` : null;
}

/** What to show after the fixed +254: "712 345 678". Never drops extra digits, and leaves other countries' numbers alone. */
export function tidyPhone(input: string): string {
  if (isForeign(input)) return input;
  const local = localDigits(input);
  return [local.slice(0, 3), local.slice(3, 6), local.slice(6)].filter(Boolean).join(" ");
}

/** What is wrong with a number, or null when it is fine. */
export function phoneProblem(input: string): string | null {
  if (toKenyanPhone(input)) return null;
  if (isForeign(input)) return "Only Kenyan mobile numbers work here.";
  return /^[^17]/.test(localDigits(input)) ? "Kenyan mobile numbers start with 7 or 1." : "Enter all 9 digits after +254.";
}

/** A phone field in any form. Kept as typed; convert with toKenyanPhone when sending. */
export const phoneField = z.string().superRefine((value, ctx) => {
  const message = phoneProblem(value);
  if (message) ctx.addIssue({ code: "custom", message });
});

/** An email that may be left empty. */
export const optionalEmail = z.string().trim().refine((value) => value === "" || z.email().safeParse(value).success, "Check the email address");
