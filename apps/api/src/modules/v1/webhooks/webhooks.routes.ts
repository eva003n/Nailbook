import { Router } from "express";
import { webhookRateLimit } from "../../../shared/middleware/rateLimit.middleware.js";
import * as webhooksController from "./webhooks.controller.js";

const router: ReturnType<typeof Router> = Router();

// POST /api/v1/webhooks/daraja — M-Pesa payment results
router.post("/daraja", webhookRateLimit, webhooksController.handleDaraja);

export { router as webhooksRoutes };
