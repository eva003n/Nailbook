import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { paymentsService } from "./payments.service.js";
import { success, paginated } from "../../../shared/utils/response.js";
import { parsePagination } from "../../../shared/utils/pagination.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";
import { ValidationError } from "../../../shared/types/errors.js";
import { redis } from "../../../shared/lib/redis.js";

// --- Validation schemas (exported for use in routes) ---

export const stkPushSchema = z.object({
  bookingId: z.string().uuid(),
  phoneNumber: z.string().regex(/^254[17]\d{8}$/, "Invalid Kenyan phone number"),
});

// --- Handlers ---

export const initiateStkPush = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const input = req.validated!.body as z.infer<typeof stkPushSchema>;
    const dedupKey = req.get("idempotency-key");

    if (!dedupKey) {
      return next(new ValidationError("Missing 'Idempotency-Key` header"));
    }

    const DEDUP_KEY_PREFIX = `cache:${dedupKey}`;
    // check if dedup key exists in redis and send previous response
    const previousResponse = await redis.get(DEDUP_KEY_PREFIX);
    if (previousResponse) {
      return success(res, JSON.parse(previousResponse), 202);
    }

    const result = await paymentsService.initiateStkPush(
      input.bookingId,
      input.phoneNumber,
    );

    await redis.setex(DEDUP_KEY_PREFIX, 86_400, JSON.stringify(result));// expire after a day
    res.set("Location", `/api/v1/payments/${result.paymentId}`);
    success(res, result, 202);
  },
);

export const paymentQuerySchema = z.object({
  status: z.string().optional(),
  kind: z.enum(["DEPOSIT", "BALANCE", "FULL"]).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  customerId: z.string().optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.string().optional(),
});
export const listPayments = asyncHandler(
  async (req: Request, res: Response, _next: NextFunction) => {
    const { page, limit, sort } = parsePagination(req.query as Record<string, unknown>, {
      sort: "createdAt:desc",
    });
    const result = await paymentsService.list({
      page,
      limit,
      status: req.query.status as string | undefined,
      kind: (req.validated!.query as z.infer<typeof paymentQuerySchema>).kind,
      from: req.query.from as string | undefined,
      to: req.query.to as string | undefined,
      customerId: req.query.customerId as string | undefined,
      search: (req.validated!.query as z.infer<typeof paymentQuerySchema>).search,
      sort,
    });

    paginated(res, result.payments, result.total, result.page, result.limit);
  },
);

export const paymentParamSchema = z.object({
  id: z.string().uuid(),
});
export const getPaymentById = asyncHandler(
  async (req: Request, res: Response, _next: NextFunction) => {
    const params = req.validated?.params as z.infer<typeof paymentParamSchema>;
    const payment = await paymentsService.getById(params.id, req.user);
    const isOwner = req.user?.role === "OWNER";
    const result = isOwner ? payment : { ...payment, amountKes: null };
    success(res, result);
  },
);

export const refundsQuerySchema = z.object({ status: z.enum(["DUE", "PAID"]).default("DUE") });
export const listRefunds = asyncHandler(
  async (req: Request, res: Response, _next: NextFunction) => {
    const { status } = req.validated!.query as z.infer<typeof refundsQuerySchema>;
    success(res, await paymentsService.listRefunds(status));
  },
);

export const refundPaymentSchema = z.object({
  reason: z.string().max(255).optional(),
});
export const refundPayment = asyncHandler(
  async (req: Request, res: Response, _next: NextFunction) => {
    const params = req.validated?.params as z.infer<typeof paymentParamSchema>;
    const body = req.validated?.body as z.infer<typeof refundPaymentSchema> | undefined;
    const payment = await paymentsService.refund(params.id, req.user.userId, body?.reason);
    success(res, payment);
  },
);

// Callback handling is in webhooks.controller.ts::handleDaraja —
// see POST /api/v1/webhooks/daraja for the M-Pesa callback route.
