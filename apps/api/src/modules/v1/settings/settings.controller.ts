import type { Request, Response } from "express";
import { z } from "zod";
import { success } from "../../../shared/utils/response.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import { settingsService } from "./settings.service.js";

/** The same limits as the database. */
export const updateSettingsSchema = z
  .strictObject({
    depositsEnabled: z.boolean().optional(),
    depositPercent: z.number().int().min(1).max(100).optional(),
    holdMinutes: z.number().int().min(5).max(120).optional(),
    freeCancelHours: z.number().int().min(0).max(168).optional(),
    minimumNoticeMinutes: z.number().int().min(0).max(10_080).optional(),
    maxAdvanceDays: z.number().int().min(1).max(365).optional(),
    cleanUpMinutes: z.number().int().min(0).max(120).multipleOf(5).optional(),
    /** Null stops counting chairs */
    pedicureChairs: z.number().int().min(1).max(50).nullable().optional(),
    autoApprove: z.boolean().optional(),
    leaveDaysPerYear: z.number().int().min(0).max(366).optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, "Nothing to change");

export const getSettings = asyncHandler(async (_req: Request, res: Response) => {
  success(res, await settingsService.get());
});

export const updateSettings = asyncHandler(async (req: Request, res: Response) => {
  success(res, await settingsService.update(req.validated!.body as z.infer<typeof updateSettingsSchema>, req.user.userId));
});
