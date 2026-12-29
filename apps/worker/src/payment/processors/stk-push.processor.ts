import type { Job } from "bullmq";
import { JOB_NAMES } from "@nailbook/core";
import { log as logger, prisma, _config as config } from "../../lib/index.js";
import { mpesaHttpClient } from "../../lib/mpesa-httpclient.js";
import { paymentQueue } from "../../lib/queues.js";
import { darajaCredentials } from "../daraja.js";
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
  ResponseDescription: string;
}

/** Sends the M-Pesa prompt to the client's phone. */
export async function stkPushProcessor(job: Job<StkPushJobData>): Promise<void> {
  const { bookingId, paymentId, phoneNumber, accountReference } = job.data;

  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { booking: true } });
  if (!payment || payment.status !== "PENDING" || payment.booking.status === "CANCELLED") {
    log.info({ event: "stk_push.skipped", paymentId, status: payment?.status }, "Nothing to collect, prompt not sent");
    return;
  }

  let prompt: DarajaPromptResponse;
  try {
    const response = await mpesaHttpClient.post<DarajaPromptResponse>("/mpesa/stkpush/v1/processrequest", {
      ...darajaCredentials(),
      TransactionType: "CustomerPayBillOnline",
      Amount: payment.amountKes,
      PartyA: phoneNumber,
      PartyB: config.DARAJA_SHORTCODE,
      PhoneNumber: phoneNumber,
      CallBackURL: config.DARAJA_CALLBACK_URL,
      AccountReference: accountReference,
      TransactionDesc: "Booking payment",
    });
    prompt = response.data;
    if (prompt.ResponseCode !== "0") throw new Error(`Daraja rejected the prompt: ${prompt.ResponseDescription}`);
  } catch (error) {
    log.error({ event: "stk_push.failed", bookingId, error: String(error) }, "Could not send the M-Pesa prompt");
    // Last try: let the client see it failed, so they can ask for another.
    if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) await markPromptNotSent(paymentId, bookingId, "FAILED");
    throw error;
  }

  const checkoutRequestId = prompt.CheckoutRequestID;
  await prisma.$transaction(async (tx) => {
    await tx.payment.update({ where: { id: paymentId }, data: { checkoutRequestId, phoneNumber } });
    const attempts = await tx.paymentTransaction.count({ where: { paymentId } });
    await tx.paymentTransaction.create({
      data: {
        paymentId, attemptNumber: attempts + 1, checkoutRequestId,
        rawRequest: { MerchantRequestID: prompt.MerchantRequestID, CheckoutRequestID: checkoutRequestId },
      },
    });
  });

  // A prompt lasts 60-90 seconds on the phone. After that, ask Daraja what happened.
  await paymentQueue.add(JOB_NAMES.STK_TIMEOUT_CHECK, { paymentId, bookingId, checkoutRequestId }, {
    attempts: 4, delay: 90_000, jobId: `timeout.${checkoutRequestId}`,
  });
  log.info({ event: "stk_push.sent", bookingId, checkoutRequestId }, "M-Pesa prompt sent");
}
