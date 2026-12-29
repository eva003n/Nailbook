import { Router } from "express";
import { authenticate, requireRole } from "../../../shared/middleware/auth.middleware.js";
import { clientLookupRateLimit } from "../../../shared/middleware/rateLimit.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as customersController from "./customers.controller.js";
import {
  createCustomerSchema,
  updateCustomerSchema,
  lookupCustomerSchema,
  uuidParamSchema,
  listCustomersQuerySchema,
  customerBookingsQuerySchema,
  customerPaymentsQuerySchema,
} from "./customers.controller.js";

const router: ReturnType<typeof Router> = Router();

// GET /api/v1/customers — technicians get only clients they have a booking with
router.get("/", authenticate, validate({ query: listCustomersQuerySchema }), customersController.listCustomers);

// POST /api/v1/customers
router.post("/", authenticate, validate(createCustomerSchema), customersController.createCustomer);

// POST /api/v1/customers/lookup — find a client to book by their full phone number.
// POST keeps the number out of web addresses and logs.
router.post("/lookup", authenticate, clientLookupRateLimit, validate(lookupCustomerSchema), customersController.lookupCustomer);

// GET /api/v1/customers/:id
router.get("/:id", authenticate, validate({ params: uuidParamSchema }), customersController.getCustomerById);

// PATCH /api/v1/customers/:id (OWNER only)
router.patch("/:id", authenticate, requireRole("OWNER", "RECEPTIONIST"), validate({ params: uuidParamSchema, body: updateCustomerSchema }), customersController.updateCustomer);

// DELETE /api/v1/customers/:id (OWNER only)
router.delete("/:id", authenticate, requireRole("OWNER"), validate({ params: uuidParamSchema }), customersController.deleteCustomer);

// GET /api/v1/customers/:id/bookings
router.get("/:id/bookings", authenticate, validate({ params: uuidParamSchema, query: customerBookingsQuerySchema }), customersController.getCustomerBookings);

// GET /api/v1/customers/:id/payments
router.get("/:id/payments", authenticate, validate({ params: uuidParamSchema, query: customerPaymentsQuerySchema }), customersController.getCustomerPayments);

export { router as customersRoutes };
