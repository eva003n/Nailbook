import type { Job } from "bullmq";
import { HttpClientError, JOB_NAMES } from "@nailbook/core";
import { log as logger, prisma, _config as config } from "../../lib/index.js";
import { mpesaHttpClient } from "../../lib/mpesa-httpclient.js";
import { paymentQueue } from "../../lib/queues.js";
import { callbackUrlFor, darajaCredentials } from "../daraja.js";
import { promptRefusal } from "../refusal.js";
import { markPromptNotSent } from "./payment-verify.processor.js";

const log = logger.child({ module: "job:stk-push" });

export interface StkPushJobData {
  bookingId: string;
  paymentId: string;
  phoneNumber: string;
  amount: number;
  accountReference: string;
}

interface DarajaPromptResponse {
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResponseCode: string;
}

/** These fail before anything reaches Daraja. */
const NEVER_CONNECTED = ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"];

/** No clear answer, so the prompt may be on the phone. Sending again could charge the client twice. */
function mayHaveBeenSent(error: unknown): boolean {
  if (!(error instanceof HttpClientError)) return false;
  if (error.status !== undefined) return [502, 504].includes(error.status);
  return !NEVER_CONNECTED.includes(error.code ?? "");
}

/**
 * The prompt is on the phone by now, so this never fails the job: a retry would send another one.
 * If it can't be saved, the result still finds the payment through the attempt's own ID.
 */
async function savePrompt(save: () => Promise<unknown>, details: Record<string, string>): Promise<void> {
  for (let tries = 1; tries <= 3; tries++) {
    try {
      await save();
      return;
    } catch (error) {
      log.error({ event: "stk_push.save_failed", ...details, tries, error: String(error) }, "The prompt was sent, but its ID could not be saved");
      if (tries < 3) await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

/** Sends the M-Pesa prompt to the client's phone. */
export async function stkPushProcessor(job: Job<StkPushJobData>): Promise<void> {
  const { bookingId, paymentId, phoneNumber, accountReference } = job.data;

  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { booking: true } });
  // A saved checkout ID means a prompt already went out. Asking for another one clears it.
  if (!payment || payment.status !== "PENDING" || payment.checkoutRequestId) {
    log.info({ event: "stk_push.skipped", paymentId, status: payment?.status }, "Nothing to collect, prompt not sent");
    return;
  }
  const { status, holdExpiresAt } = payment.booking;
  if (status === "CANCELLED" || (status === "PENDING" && holdExpiresAt && holdExpiresAt <= new Date())) {
    await markPromptNotSent(paymentId, bookingId, "EXPIRED");
    log.warn({ event: "stk_push.too_late", bookingId, paymentId }, "The booking is cancelled or its time to pay is over, prompt not sent");
    return;
  }

  // Saved first: if Daraja's reply never comes, the result still leads back to this row.
  const attempts = await prisma.paymentTransaction.count({ where: { paymentId } });
  const { id: attemptId } = await prisma.paymentTransaction.create({ data: { paymentId, attemptNumber: attempts + 1 } });

  let prompt: DarajaPromptResponse;
  try {
    const response = await mpesaHttpClient.post<DarajaPromptResponse>("/mpesa/stkpush/v1/processrequest", {
      ...darajaCredentials(),
      TransactionType: "CustomerPayBillOnline",
      Amount: payment.amountKes,
      PartyA: phoneNumber,
      PartyB: config.DARAJA_SHORTCODE,
      PhoneNumber: phoneNumber,
      CallBackURL: callbackUrlFor(attemptId),
      AccountReference: accountReference,
      TransactionDesc: "Booking payment",
    });
    prompt = response.data;
    if (prompt.ResponseCode !== "0") throw new Error(`M-Pesa rejected the prompt with code ${prompt.ResponseCode}`);
  } catch (error) {
    if (mayHaveBeenSent(error)) {
      // Stays pending: the client can ask again in 90 seconds, and the sweep expires it if they don't.
      log.error({ event: "stk_push.no_answer", bookingId, paymentId, attemptId, error: String(error) }, "M-Pesa didn't answer, so the prompt may or may not have been sent");
      return;
    }
    log.error({ event: "stk_push.failed", bookingId, error: String(error), refusal: promptRefusal(error) }, "Could not send the M-Pesa prompt");
    await prisma.paymentTransaction.update({ where: { id: attemptId }, data: { resultDesc: "The prompt was not sent" } });
    // Last try: let the client see it failed, so they can ask for another.
    if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) await markPromptNotSent(paymentId, bookingId, "FAILED");
    throw error;
  }

  const checkoutRequestId = prompt.CheckoutRequestID;
  const rawRequest = { MerchantRequestID: prompt.MerchantRequestID, CheckoutRequestID: checkoutRequestId };
  await savePrompt(() => prisma.$transaction([
    prisma.payment.update({ where: { id: paymentId }, data: { checkoutRequestId, phoneNumber } }),
    prisma.paymentTransaction.update({ where: { id: attemptId }, data: { checkoutRequestId, rawRequest } }),
  ]), { bookingId, attemptId, checkoutRequestId });

  // A prompt lasts 60-90 seconds on the phone. After that, ask Daraja what happened.
  await paymentQueue.add(JOB_NAMES.STK_TIMEOUT_CHECK, { paymentId, bookingId, checkoutRequestId, attemptId }, {
    attempts: 4, delay: 90_000, jobId: `timeout.${checkoutRequestId}`,
  });
  log.info({ event: "stk_push.sent", bookingId, checkoutRequestId }, "M-Pesa prompt sent");
}
