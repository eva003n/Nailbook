import { Router } from "express";
import {
  authenticate,
  requireRole,
} from "../../../shared/middleware/auth.middleware.js";
import { idempotencyMiddleware } from "../../../shared/middleware/idempotency.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as bookingsController from "./bookings.controller.js";
import {
  createBookingSchema,
  uuidParamSchema,
  listBookingsQuerySchema,
  patchNotesSchema,
  approveSchema,
  cancelSchema,
  rescheduleSchema,
  markPaidSchema,
  noShowSchema,
  completeSchema,
  arrivedSchema,
  delaySchema,
} from "./bookings.controller.js";
import { requireOwnBooking } from "./bookings.access.js";

const router: ReturnType<typeof Router> = Router();
const ownBooking = requireOwnBooking((req) => (req.validated!.params as { id: string }).id);

// GET /api/v1/bookings — paginated, filterable list
router.get("/", authenticate, validate({ query: listBookingsQuerySchema }), bookingsController.listBookings);

// GET /api/v1/bookings/today
router.get("/today", authenticate, bookingsController.getTodayBookings);

// GET /api/v1/bookings/:id
router.get("/:id", authenticate, validate({ params: uuidParamSchema }), bookingsController.getBookingById);

// POST /api/v1/bookings — create booking
router.post("/", authenticate, validate(createBookingSchema), bookingsController.createBooking);


// PATCH /api/v1/bookings/:id — partial edit (notes only)
router.patch(
  "/:id",
  authenticate,
  validate({ params: uuidParamSchema, body: patchNotesSchema }),
  ownBooking,
  idempotencyMiddleware,
  bookingsController.patchBookingNotes,
);

// POST /api/v1/bookings/:id/approve (owner and front desk)
router.post(
  "/:id/approve",
  authenticate,
  requireRole("OWNER", "RECEPTIONIST"),
  validate({ params: uuidParamSchema, body: approveSchema }),
  idempotencyMiddleware,
  bookingsController.approveBooking,
);

// POST /api/v1/bookings/:id/cancel
router.post(
  "/:id/cancel",
  authenticate,
  validate({ params: uuidParamSchema, body: cancelSchema }),
  ownBooking,
  idempotencyMiddleware,
  bookingsController.cancelBooking,
);

// POST /api/v1/bookings/:id/reschedule
router.post(
  "/:id/reschedule",
  authenticate,
  validate({ params: uuidParamSchema, body: rescheduleSchema }),
  ownBooking,
  idempotencyMiddleware,
  bookingsController.rescheduleBooking,
);

// POST /api/v1/bookings/:id/mark-paid (owner and front desk)
router.post(
  "/:id/mark-paid",
  authenticate,
  requireRole("OWNER", "RECEPTIONIST"),
  validate({ params: uuidParamSchema, body: markPaidSchema }),
  idempotencyMiddleware,
  bookingsController.markBookingPaid,
);

// POST /api/v1/bookings/:id/no-show
router.post(
  "/:id/no-show",
  authenticate,
  validate({ params: uuidParamSchema, body: noShowSchema }),
  ownBooking,
  idempotencyMiddleware,
  bookingsController.markBookingAsMissed,
);

// POST /api/v1/bookings/:id/complete
router.post(
  "/:id/complete",
  authenticate,
  validate({ params: uuidParamSchema, body: completeSchema }),
  ownBooking,
  idempotencyMiddleware,
  bookingsController.markBookingCompleted,
);

// POST /api/v1/bookings/:id/arrived — a booked client is here
router.post(
  "/:id/arrived",
  authenticate,
  validate({ params: uuidParamSchema, body: arrivedSchema }),
  ownBooking,
  idempotencyMiddleware,
  bookingsController.markBookingArrived,
);

// POST /api/v1/bookings/:id/delay — text the client that their visit starts late
router.post(
  "/:id/delay",
  authenticate,
  validate({ params: uuidParamSchema, body: delaySchema }),
  ownBooking,
  idempotencyMiddleware,
  bookingsController.tellDelay,
);

// DELETE /api/v1/bookings/:id — soft delete (OWNER only)
router.delete("/:id", authenticate, requireRole("OWNER"), validate({ params: uuidParamSchema }), bookingsController.softDeleteBooking);

export { router as bookingsRoutes };
