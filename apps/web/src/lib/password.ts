import { z } from "zod";

const next = z.string().min(12, "Use at least 12 characters").max(72, "Use at most 72 characters");
const same = { path: ["again"], message: "The two new passwords are different" };

export const NewPasswordSchema = z.object({ next, again: z.string() }).refine((v) => v.next === v.again, same);
export const ChangePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), next, again: z.string() })
  .refine((v) => v.next === v.again, same);
