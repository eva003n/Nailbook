import axios from "axios";
import { _config as config } from "../../lib/config.js";
import { DeliveryError, NotConfiguredError } from "../delivery.js";

/** Anything that can send a text message. Swap providers by adding another one. */
export interface SmsProvider {
  /** @returns the provider's message id */
  send(to: string, text: string): Promise<string | null>;
}

interface AfricasTalkingResponse {
  SMSMessageData?: {
    Message?: string;
    Recipients?: Array<{ statusCode?: number; status?: string; messageId?: string }>;
  };
}

/** 100 processed, 101 sent, 102 queued. Anything else means it won't be delivered. */
const ACCEPTED = [100, 101, 102];

export const africasTalking: SmsProvider = {
  async send(to, text) {
    const host = config.AT_USERNAME === "sandbox" ? "api.sandbox.africastalking.com" : "api.africastalking.com";
    const body = new URLSearchParams({
      username: config.AT_USERNAME,
      to: `+${to.replace(/^\+/, "")}`,
      message: text,
      bulkSMSMode: "1",
      ...(config.AT_SENDER_ID ? { from: config.AT_SENDER_ID } : {}),
    });

    let data: AfricasTalkingResponse;
    try {
      ({ data } = await axios.post<AfricasTalkingResponse>(`https://${host}/version1/messaging`, body, {
        headers: { apikey: config.AT_API_KEY, Accept: "application/json" },
        timeout: 20_000,
      }));
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status) throw new DeliveryError(`SMS provider answered ${status}`, status >= 500 || status === 429);
      const code = axios.isAxiosError(error) ? error.code : undefined;
      if (code === "ECONNREFUSED" || code === "ENOTFOUND") throw new DeliveryError("SMS provider unreachable", true);
      // The connection dropped after sending. Trying again could text the client twice.
      throw new DeliveryError("No answer from the SMS provider; it may or may not have been sent", false);
    }

    const recipient = data.SMSMessageData?.Recipients?.[0];
    if (!recipient || !ACCEPTED.includes(Number(recipient.statusCode))) {
      throw new DeliveryError(`SMS rejected: ${recipient?.status ?? data.SMSMessageData?.Message ?? "no recipient"}`, false);
    }
    return recipient.messageId ?? null;
  },
};

export async function sendSms(to: string, text: string, provider: SmsProvider = africasTalking): Promise<string | null> {
  if (!config.AT_API_KEY || !config.AT_USERNAME) throw new NotConfiguredError("SMS");
  return provider.send(to, text);
}
