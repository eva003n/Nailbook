import type { Job } from "bullmq";
import type { Prisma } from "@nailbook/core";
import { log as logger } from "../../lib/index.js";
import { extractCallbackMetadata, isStkCallbackSuccess, parseStkCallbackBody } from "../schemas.js";
import { parseDarajaDate, queryPrompt } from "../daraja.js";
import { saveResult } from "../record.js";

const log = logger.child({ module: "job:stk-callback" });

export interface StkCallbackJobData {
  checkoutRequestId: string;
  resultCode: number;
  rawCallback: unknown;
  /** Our own ID for the prompt. Missing for prompts sent before it was added */
  attemptId?: string;
}

/**
 * A result Daraja sent us. Callbacks aren't signed, so "paid" is only believed
 * after asking Daraja itself. If Daraja can't answer, the job fails and is
 * retried; the timeout check and the sweep are the safety net.
 */
export async function processStkCallback(job: Job<StkCallbackJobData>): Promise<void> {
  const { checkoutRequestId, resultCode, rawCallback, attemptId } = job.data;

  if (resultCode !== 0) {
    const saved = await saveResult(checkoutRequestId, resultCode, { attemptId, rawCallback: rawCallback as Prisma.InputJsonValue });
    log.info({ event: "stk_callback.not_paid", checkoutRequestId, resultCode, change: saved.change }, "Payment not completed");
    return;
  }

  const confirmed = await queryPrompt(checkoutRequestId);
  if (confirmed.resultCode !== 0) {
    log.error({ event: "stk_callback.contradicted", checkoutRequestId, queryResult: confirmed.resultCode },
      "Callback says paid but Daraja does not; using Daraja's answer");
    await saveResult(checkoutRequestId, confirmed.resultCode, { attemptId });
    return;
  }

  const saved = await saveResult(checkoutRequestId, 0, {
    ...readDetails(rawCallback), attemptId, rawCallback: rawCallback as Prisma.InputJsonValue,
  });
  log.info({ event: "stk_callback.paid", checkoutRequestId, change: saved.change, reason: saved.reason }, "Payment recorded");
}

/** Amount, receipt and time. A callback we can't read is still a payment. */
function readDetails(rawCallback: unknown) {
  try {
    const { stkCallback } = parseStkCallbackBody(rawCallback).Body;
    if (!isStkCallbackSuccess(stkCallback)) return {};
    const details = extractCallbackMetadata(stkCallback);
    return {
      amountKes: details.amount,
      receiptNumber: details.mpesaReceiptNumber,
      paidAt: parseDarajaDate(details.transactionDate),
    };
  } catch (error) {
    log.error({ event: "stk_callback.unreadable", error: String(error) }, "Could not read the callback's details");
    return {};
  }
}
