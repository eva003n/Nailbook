import { Router } from "express";
import { authenticate } from "../../../shared/middleware/auth.middleware.js";
import { idempotencyMiddleware } from "../../../shared/middleware/idempotency.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as walkInsController from "./walk-ins.controller.js";
import {
  addSchema, didNotStaySchema, leaveSchema, optionsSchema, smsSchema, startSchema, walkInParamSchema,
} from "./walk-ins.controller.js";

// Any staff member can do all of this (FR-WK-01).
const router: ReturnType<typeof Router> = Router();
const params = walkInParamSchema;

// GET /api/v1/walk-ins — who is waiting, and today's count
router.get("/", authenticate, walkInsController.listWalkIns);

// POST /api/v1/walk-ins/options — who could take these services, and when. Changes nothing
router.post("/options", authenticate, validate(optionsSchema), walkInsController.getOptions);

// GET /api/v1/walk-ins/if-freed/:id — what marking this booking as a no-show would free
router.get("/if-freed/:id", authenticate, validate({ params }), walkInsController.getIfFreed);

// POST /api/v1/walk-ins — add to the waiting list
router.post("/", authenticate, idempotencyMiddleware, validate(addSchema), walkInsController.addToList);

// POST /api/v1/walk-ins/start — start someone who just came
router.post("/start", authenticate, idempotencyMiddleware, validate(addSchema), walkInsController.startNow);

// POST /api/v1/walk-ins/did-not-stay — count someone who never joined the list
router.post("/did-not-stay", authenticate, idempotencyMiddleware, validate(didNotStaySchema), walkInsController.didNotStay);

// POST /api/v1/walk-ins/:id/start
router.post("/:id/start", authenticate, idempotencyMiddleware, validate({ params, body: startSchema }), walkInsController.startWaiting);

// POST /api/v1/walk-ins/:id/left
router.post("/:id/left", authenticate, idempotencyMiddleware, validate({ params, body: leaveSchema }), walkInsController.markLeft);

// POST /api/v1/walk-ins/:id/sms — text them that it is their turn
router.post("/:id/sms", authenticate, idempotencyMiddleware, validate({ params, body: smsSchema }), walkInsController.sendTurnSms);

export { router as walkInsRoutes };
