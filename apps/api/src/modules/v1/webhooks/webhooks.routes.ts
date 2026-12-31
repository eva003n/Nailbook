import { Router } from "express";
import { webhookRateLimit } from "../../../shared/middleware/rateLimit.middleware.js";
import * as webhooksController from "./webhooks.controller.js";

const router: ReturnType<typeof Router> = Router();

// POST /api/v1/webhooks/daraja — M-Pesa payment results
router.post("/daraja", webhookRateLimit, webhooksController.handleDaraja);
// The same, for a prompt that carries our own ID. The worker adds it to the callback address.
router.post("/daraja/:attemptId", webhookRateLimit, webhooksController.handleDaraja);

export { router as webhooksRoutes };
