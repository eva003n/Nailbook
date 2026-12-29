import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { publicService } from "./public.service.js";
import { success, created } from "../../../shared/utils/response.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import { ValidationError } from "../../../shared/types/errors.js";
import { redis } from "../../../shared/lib/redis.js";

// --- Validation schemas (exported for use in routes) ---

export const publicAvailabilitySchema = z.object({
  serviceIds: z.string().min(1),
  date: z.iso.date(),
  /** Leave out for "anyone available" */
  technicianId: z.uuid().optional(),
});

export const publicCreateBookingSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().min(9).max(16),
  /** Optional: for a written confirmation */
  email: z.union([z.email().max(200), z.literal("")]).optional(),
  serviceIds: z.array(z.string().uuid()).min(1).max(5),
  technicianId: z.uuid().optional(),
  appointmentAt: z.iso.datetime(),
  notes: z.string().max(500).optional(),
  // KDPA: client must agree to appointment messages before we store their details
  consent: z.literal(true),
  /** The version of the salon's rules the client accepted. Needed when a deposit is due */
  acceptedRules: z.string().max(40).optional(),
});

export const referenceParamSchema = z.object({
  reference: z.string().min(3).max(40),
});

export const phoneQuerySchema = z.object({
  phone: z.string().min(9).max(16),
});

export const rescheduleTimesQuerySchema = z.object({
  phone: z.string().min(9).max(16),
  date: z.iso.date(),
});

export const publicRescheduleSchema = z.object({
  phone: z.string().min(9).max(16),
  appointmentAt: z.iso.datetime(),
});

export const publicCancelSchema = z.object({
  phone: z.string().min(9).max(16),
  reason: z.string().trim().max(255).optional(),
});

export const publicPaySchema = z.object({
  phone: z.string().min(9).max(16),
  phoneNumber: z.string().min(9).max(16),
});

// --- Handlers ---

export const listServices = asyncHandler(async (_req: Request, res: Response) => {
  success(res, await publicService.listServices());
});

export const getBookingRules = asyncHandler(async (_req: Request, res: Response) => {
  success(res, await publicService.getBookingRules());
});

export const listTechnicians = asyncHandler(async (_req: Request, res: Response) => {
  success(res, await publicService.listTechnicians());
});

export const getAvailability = asyncHandler(async (req: Request, res: Response) => {
  const input = req.validated!.query as z.infer<typeof publicAvailabilitySchema>;
  success(res, await publicService.getAvailability(input.date, input.serviceIds, input.technicianId));
});

export const createBooking = asyncHandler(async (req: Request, res: Response) => {
  const input = req.validated!.body as z.infer<typeof publicCreateBookingSchema>;
  created(res, await publicService.createBooking(input));
});

export const getBooking = asyncHandler(async (req: Request, res: Response) => {
  const params = req.validated!.params as z.infer<typeof referenceParamSchema>;
  const query = req.validated!.query as z.infer<typeof phoneQuerySchema>;
  success(res, await publicService.getBooking(params.reference, query.phone));
});

export const getRescheduleTimes = asyncHandler(async (req: Request, res: Response) => {
  const { reference } = req.validated!.params as z.infer<typeof referenceParamSchema>;
  const { phone, date } = req.validated!.query as z.infer<typeof rescheduleTimesQuerySchema>;
  success(res, await publicService.getRescheduleTimes(reference, phone, date));
});

export const rescheduleBooking = asyncHandler(async (req: Request, res: Response) => {
  const { reference } = req.validated!.params as z.infer<typeof referenceParamSchema>;
  const { phone, appointmentAt } = req.validated!.body as z.infer<typeof publicRescheduleSchema>;
  success(res, await publicService.rescheduleBooking(reference, phone, appointmentAt));
});

export const cancelBooking = asyncHandler(async (req: Request, res: Response) => {
  const { reference } = req.validated!.params as z.infer<typeof referenceParamSchema>;
  const { phone, reason } = req.validated!.body as z.infer<typeof publicCancelSchema>;
  success(res, await publicService.cancelBooking(reference, phone, reason));
});

export const payBooking = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const params = req.validated!.params as z.infer<typeof referenceParamSchema>;
    const body = req.validated!.body as z.infer<typeof publicPaySchema>;
    const dedupKey = req.get("idempotency-key");
    if (!dedupKey) {
      return next(new ValidationError("Missing 'Idempotency-Key' header"));
    }

    // Same replay protection as the staff STK push endpoint
    const cacheKey = `cache:public-pay:${dedupKey}`;
    const previous = await redis.get(cacheKey);
    if (previous) {
      return success(res, JSON.parse(previous), 202);
    }

    const result = await publicService.payBooking(params.reference, body.phone, body.phoneNumber);
    await redis.setex(cacheKey, 86_400, JSON.stringify(result));
    success(res, result, 202);
  },
);
