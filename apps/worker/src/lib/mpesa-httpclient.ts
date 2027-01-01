import axios from "axios";
import { _config as config } from "./config.js";
import { log } from "./logger.js";
import { createHttpClient } from "@nailbook/core";
import { redis } from "./redis.js";

import { z } from "zod";

const authResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.coerce.number(),
});

const MPESA_ACCESS_TOKEN_KEY = "mpesa:access_token";
const TOKEN_TTL_BUFFER_SECONDS = 60; // refresh before actual expiry

/** Why signing in failed, in words that are safe to log: never the key, the secret or M-Pesa's reply. */
function signInFailure(error: unknown): string {
  if (error instanceof z.ZodError) return "the answer had no usable access token";
  if (!axios.isAxiosError(error)) return "unexpected error";
  if (error.response) return `refused with status ${error.response.status}`;
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return "no answer in time";
  return `could not connect (${error.code ?? "unknown"})`;
}

async function getAccessToken(): Promise<string> {
  const existing = await redis.get(MPESA_ACCESS_TOKEN_KEY);
  if (existing) return existing;

  const credentials = Buffer.from(
    `${config.DARAJA_CONSUMER_KEY}:${config.DARAJA_CONSUMER_SECRET}`,
  ).toString("base64");
  try {
    const response = await axios.get<unknown>(`${config.DARAJA_BASE_URL}/oauth/v1/generate`, {
      headers: { Authorization: `Basic ${credentials}` },
      params: { grant_type: "client_credentials" },
      timeout: 30_000,
    });
    const { access_token, expires_in } = authResponseSchema.parse(response.data);
    await redis.setex(MPESA_ACCESS_TOKEN_KEY, Math.max(1, expires_in - TOKEN_TTL_BUFFER_SECONDS), access_token);
    return access_token;
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    const reason = signInFailure(error);
    log.error({ event: "mpesa.authorization.failed", status, reason }, "Mpesa access token generation failed");
    throw new Error(`Could not sign in to M-Pesa: ${reason}`);
  }
}

export const mpesaHttpClient = createHttpClient(
  {
    serviceName: "mpesa",
    baseURL: config.DARAJA_BASE_URL,
    // Payments are handled one at a time and a client has minutes to pay, so don't wait long.
    timeoutMs: 30_000,
    maxRetries: 0, // the queue retries; resending here could put two prompts on the phone
    getAuthHeader: async () => ({
      Authorization: `Bearer ${await getAccessToken()}`,
    }),
    defaultHeaders: {
      "Content-Type": "application/json",
    },
  },
  log,
);
