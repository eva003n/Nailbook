import { Router } from "express";
import { authenticate, requireRole } from "../../../shared/middleware/auth.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as c from "./settings.controller.js";

const router: ReturnType<typeof Router> = Router();
router.use(authenticate, requireRole("OWNER"));

// GET, PATCH /api/v1/settings — deposits, cancellation, booking limits, chairs and leave
router.get("/", c.getSettings);
router.patch("/", validate(c.updateSettingsSchema), c.updateSettings);

export { router as settingsRoutes };
