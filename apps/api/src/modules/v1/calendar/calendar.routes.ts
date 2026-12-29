import { Router } from "express";
import { authenticate } from "../../../shared/middleware/auth.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as calendarController from "./calendar.controller.js";

const router: ReturnType<typeof Router> = Router();

// GET /api/v1/calendar?date=YYYY-MM-DD
router.get("/", authenticate, validate({ query: calendarController.calendarQuerySchema }), calendarController.getDay);

export { router as calendarRoutes };
