import axios from "axios";
import { _config as config } from "../../lib/config.js";
import { DeliveryError, NotConfiguredError } from "../delivery.js";

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Sends one email with Resend. The key stops a retry from sending it twice. */
export async function sendEmail(email: Email, idempotencyKey: string): Promise<void> {
  if (!config.RESEND_API_KEY || !config.EMAIL_FROM) throw new NotConfiguredError("Email");
  try {
    await axios.post(
      "https://api.resend.com/emails",
      { from: config.EMAIL_FROM, to: [email.to], subject: email.subject, html: email.html, text: email.text },
      {
        headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, "Idempotency-Key": idempotencyKey },
        timeout: 20_000,
      },
    );
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    throw new DeliveryError(
      status ? `Email provider answered ${status}` : "Email provider unreachable",
      !status || status >= 500 || status === 429,
    );
  }
}
