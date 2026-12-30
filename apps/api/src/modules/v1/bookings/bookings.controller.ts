import type { Request, Response } from "express";
import { z } from "zod";
import { bookingsService, type Actor } from "./bookings.service.js";
import { forViewer } from "./bookings.access.js";
import {
  success,
  created,
  noContent,
  paginated,
} from "../../../shared/utils/response.js";
import { parsePagination } from "../../../shared/utils/pagination.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";

// --- Validation schemas (exported for use in routes) ---

export const createBookingSchema = z.object({
  customerId: z.uuid(),
  serviceIds: z.array(z.string().uuid()).min(1), // multi-service
  appointmentAt: z.iso.datetime(),
  notes: z.string().max(500).optional(),
  /** Leave out for "anyone available" */
  technicianId: z.uuid().optional(),
});



export const uuidParamSchema = z.object({
  id: z.string().uuid(),
});

export const listBookingsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.string().optional(),
  paymentStatus: z.string().optional(),
  awaitingDeposit: z.enum(["true", "false"]).optional(),
  customerId: z.string().uuid().optional(),
  serviceId: z.string().uuid().optional(),
  technicianId: z.string().uuid().optional(),
  search: z.string().trim().max(100).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD format").optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  sort: z.string().optional(),
});

// --- Booking transition (action-resource) schemas ---

export const patchNotesSchema = z.object({
  notes: z.string().max(500).nullable(),
});

export const approveSchema = z.object({}).optional();

export const cancelSchema = z.object({
  reason: z.string().max(255).optional(),
});

export const rescheduleSchema = z.object({
  appointmentAt: z.string().datetime(),
  /** Leave out to keep the same technician */
  technicianId: z.uuid().optional(),
  reason: z.string().max(255).optional(),
});

export const markPaidSchema = z.object({
  method: z.enum(["CASH"]),
});

export const noShowSchema = z.object({
  notes: z.string().max(500).optional(),
}).optional();

export const delaySchema = z.object({
  /** How late the visit will start */
  minutes: z.number().int().min(5).max(180),
});

export const completeSchema = z.object({}).optional();

export const arrivedSchema = z.object({}).optional();


// --- Handlers ---

type IdParams = z.infer<typeof uuidParamSchema>;
const idOf = (req: Request) => (req.validated!.params as IdParams).id;
export const actorOf = (req: Request): Actor => ({ type: req.user.role === "OWNER" ? "OWNER" : "STAFF", id: req.user.userId });
/** One booking, as this person may see it. */
const shown = async (req: Request, booking: Parameters<typeof forViewer>[0][number]) => (await forViewer([booking], req.user))[0];

export const listBookings = asyncHandler(async (req: Request, res: Response) => {
  const query = req.validated!.query as z.infer<typeof listBookingsQuerySchema>;
  const { page, limit, sort } = parsePagination(req.query as Record<string, unknown>, { sort: "appointmentAt:asc" });
  const result = await bookingsService.list({
    page, limit, sort, viewer: req.user,
    status: query.status,
    paymentStatus: query.paymentStatus,
    awaitingDeposit: query.awaitingDeposit === undefined ? undefined : query.awaitingDeposit === "true",
    customerId: query.customerId,
    serviceId: query.serviceId,
    technicianId: query.technicianId,
    search: query.search,
    date: query.date,
    from: query.from,
    to: query.to,
  });
  paginated(res, await forViewer(result.bookings, req.user), result.total, result.page, result.limit);
});

export const getTodayBookings = asyncHandler(async (req: Request, res: Response) => {
  success(res, await forViewer(await bookingsService.getTodayBookings(), req.user));
});

export const getBookingById = asyncHandler(async (req: Request, res: Response) => {
  success(res, await shown(req, await bookingsService.getById(idOf(req))));
});

export const createBooking = asyncHandler(async (req: Request, res: Response) => {
  const input = req.validated!.body as z.infer<typeof createBookingSchema>;
  created(res, await shown(req, await bookingsService.create({ ...input, actor: actorOf(req) })));
});

export const patchBookingNotes = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validated!.body as z.infer<typeof patchNotesSchema>;
  success(res, await shown(req, await bookingsService.updateNotes(idOf(req), body.notes)));
});

export const approveBooking = asyncHandler(async (req: Request, res: Response) => {
  success(res, await shown(req, await bookingsService.approve(idOf(req), actorOf(req))));
});

export const cancelBooking = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validated!.body as z.infer<typeof cancelSchema>;
  success(res, await shown(req, await bookingsService.cancel(idOf(req), actorOf(req), body.reason)));
});

export const rescheduleBooking = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validated!.body as z.infer<typeof rescheduleSchema>;
  success(res, await shown(req, await bookingsService.reschedule(idOf(req), body, actorOf(req))));
});

export const markBookingCompleted = asyncHandler(async (req: Request, res: Response) => {
  success(res, await shown(req, await bookingsService.markCompleted(idOf(req), actorOf(req))));
});

export const markBookingArrived = asyncHandler(async (req: Request, res: Response) => {
  success(res, await shown(req, await bookingsService.markArrived(idOf(req), actorOf(req))));
});

export const tellDelay = asyncHandler(async (req: Request, res: Response) => {
  const { minutes } = req.validated!.body as z.infer<typeof delaySchema>;
  success(res, await shown(req, await bookingsService.tellDelay(idOf(req), minutes, actorOf(req))));
});

export const markBookingAsMissed = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validated!.body as z.infer<typeof noShowSchema>;
  success(res, await shown(req, await bookingsService.markMissed(idOf(req), actorOf(req), body?.notes)));
});

export const markBookingPaid = asyncHandler(async (req: Request, res: Response) => {
  success(res, await shown(req, await bookingsService.markPaid(idOf(req), req.user)));
});

export const softDeleteBooking = asyncHandler(async (req: Request, res: Response) => {
  await bookingsService.softDelete(idOf(req), req.user.userId);
  noContent(res);
});
