import type { Request, Response } from "express";
import { JOB_NAMES } from "@nailbook/core";
import { z } from "zod";
import { logger, paymentQueue } from "../../../shared/lib/index.js";
import { DarajaCallbackSchema } from "./schemas.js";

const log = logger.child({ module: "webhooks.controller" });

export const handleDaraja = async (
  req: Request,
  res: Response,
) => {
  try {
    log.info(
      { event: "payment.callback.received" },
      "M-Pesa callback received",
    );

    // 1. Respond immediately to Daraja — acknowledge before processing
    res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });

    // 2. Validate the callback payload with Zod
    const parsed = DarajaCallbackSchema.safeParse(req.body);
    if (!parsed.success) {
      log.warn(
        { event: "payment.callback.invalid_schema", error: parsed.error },
        "Invalid M-Pesa callback payload",
      );
      return;
    }

    const { stkCallback } = parsed.data.Body;
    const { CheckoutRequestID, ResultCode } = stkCallback;

    // Without a usable ID, the result is matched by M-Pesa's own ID only.
    const attemptId = z.uuid().safeParse(req.params.attemptId).data;

    // 3. Enqueue payment-callback job for async processing
    //    The worker handles all DB mutations and side effects inside a
    //    transaction — never mutate payment state inline in the HTTP handler.
    await paymentQueue.add(
      JOB_NAMES.STK_CALLBACK,
      {
        checkoutRequestId: CheckoutRequestID,
        resultCode: ResultCode,
        rawCallback: req.body, // pass full body for metadata extraction
        ...(attemptId ? { attemptId } : {}),
      },
      {
        jobId: CheckoutRequestID, // Daraja may send the same result twice
        attempts: 6, // confirming with Daraja can fail for a few minutes
      },
    );

    log.info(
      {
        event: "payment.callback.enqueued",
        checkoutRequestId: CheckoutRequestID,
        resultCode: ResultCode,
      },
      "Payment callback enqueued for processing",
    );
  } catch (error) {
    const err = error as unknown as Error;
    log.error(
      {
        event: "Payment.callback.error",
        error,
      },
      err.message,
    );
  }
};
