/** Daraja request helpers shared by the prompt, the status check and the sweep. */
import { fromNairobi, nairobiDate } from "@nailbook/core";
import { _config as config } from "../lib/config.js";
import { mpesaHttpClient } from "../lib/mpesa-httpclient.js";

/** "YYYYMMDDHHmmss" in Nairobi, and the matching password. */
export function darajaCredentials(now = new Date()) {
  const date = nairobiDate(now);
  const seconds = Math.floor((now.getTime() - fromNairobi(date).getTime()) / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const Timestamp =
    date.replaceAll("-", "") + two(Math.floor(seconds / 3600)) + two(Math.floor(seconds / 60) % 60) + two(seconds % 60);
  return {
    BusinessShortCode: config.DARAJA_SHORTCODE,
    Password: Buffer.from(`${config.DARAJA_SHORTCODE}${config.DARAJA_PASSKEY}${Timestamp}`).toString("base64"),
    Timestamp,
  };
}

/** Where Daraja sends this prompt's result. It ends in our own ID, in case Daraja's reply never reaches us. */
export function callbackUrlFor(attemptId: string): string {
  const url = new URL(config.DARAJA_CALLBACK_URL);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/${attemptId}`;
  return url.toString();
}

/** Daraja sends TransactionDate as "YYYYMMDDHHmmss" in Nairobi time. */
export function parseDarajaDate(raw: string): Date | undefined {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(raw);
  if (!m) return undefined;
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+03:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Ask Daraja what happened to a prompt. Throws when it can't say yet. */
export async function queryPrompt(checkoutRequestId: string): Promise<{ resultCode: number; resultDesc: string }> {
  const { data } = await mpesaHttpClient.post<{ ResultCode?: string | number; ResultDesc?: string }>(
    "/mpesa/stkpushquery/v1/query",
    { ...darajaCredentials(), CheckoutRequestID: checkoutRequestId },
  );
  const resultCode = data.ResultCode === undefined || data.ResultCode === "" ? NaN : Number(data.ResultCode);
  if (Number.isNaN(resultCode)) throw new Error("Daraja returned no result for this prompt");
  return { resultCode, resultDesc: data.ResultDesc ?? "" };
}
