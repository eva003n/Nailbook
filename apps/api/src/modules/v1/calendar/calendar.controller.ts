import type { Request, Response } from "express";
import { z } from "zod";
import { success } from "../../../shared/utils/response.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import { calendarService } from "./calendar.service.js";

export const calendarQuerySchema = z.object({ date: z.iso.date() });

export const getDay = asyncHandler(async (req: Request, res: Response) => {
  const { date } = req.validated!.query as z.infer<typeof calendarQuerySchema>;
  success(res, await calendarService.getDay(date, req.user));
});
