import { Router } from "express";
import * as eventsController from "./events.controller.js";
import { authenticate } from "../../../shared/middleware/auth.middleware.js";

const router: ReturnType<typeof Router> = Router();
// GET /api/v1/events
router
  .route("/")
  // Without its own answer, HEAD would run the GET handler, which never ends.
  .head(authenticate, eventsController.keepSignedIn)
  .get(authenticate, eventsController.connectSse);

export { router as eventsRoutes };