import { z } from "zod";

/** Any way of typing a Kenyan mobile number to 2547XXXXXXXX, or null. */
export function toKenyanPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "").replace(/^0+/, "");
  const local = digits.startsWith("254") ? digits.slice(3).replace(/^0/, "") : digits;
  return /^[17]\d{8}$/.test(local) ? `254${local}` : null;
}

/** A phone field in any form. Kept as typed; convert with toKenyanPhone when sending. */
export const phoneField = z.string().refine((value) => toKenyanPhone(value) !== null, "Enter a Kenyan mobile number, like 0712 345 678");

/** An email that may be left empty. */
export const optionalEmail = z.string().trim().refine((value) => value === "" || z.email().safeParse(value).success, "Check the email address");
