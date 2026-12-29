import type { Request, Response } from "express";
import { z } from "zod";
import { slotsService } from "./slots.service.js";
import { success } from "../../../shared/utils/response.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";

// --- Validation schemas (exported for use in routes) ---

export const availabilitySchema = z.object({
  serviceIds: z.string().min(1),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD format"),
  timePeriod: z.enum(["morning", "afternoon", "evening"]).optional(),
  technicianId: z.uuid().optional(),
  excludeBookingId: z.uuid().optional(),
});

// --- Handlers ---

export const getAvailability = asyncHandler(async (req: Request, res: Response) => {
  const { date, serviceIds, timePeriod, ...options } = req.validated!.query as z.infer<typeof availabilitySchema>;
  success(
    res,
    timePeriod
      ? await slotsService.getRecommendedSlots(date, serviceIds, timePeriod, options)
      : await slotsService.getAvailableSlots(date, serviceIds, options),
  );
});
