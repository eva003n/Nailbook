import type { Request, Response } from "express";
import { dashboardService } from "./dashboard.service.js";
import { success } from "../../../shared/utils/response.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";

export const getStats = asyncHandler(async (req: Request, res: Response) => {
  success(res, await dashboardService.getStats(req.user.role), undefined, { type: "no-cache", maxAgeSec: 15 });
});
