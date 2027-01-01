import { HttpClientError } from "@nailbook/core";

/** What Safaricom's messages mean, in our own words. Its codes are shared by several problems, so the text decides. */
const REASONS: Array<[RegExp, string]> = [
  [/lock subscriber|already in process/i, "another M-Pesa prompt is still open on this phone"],
  [/wrong credentials/i, "DARAJA_SHORTCODE and DARAJA_PASSKEY don't match"],
  [/merchant does not exist/i, "DARAJA_SHORTCODE is wrong, or not set up for prompts"],
  [/callbackurl/i, "DARAJA_CALLBACK_URL was not accepted"],
  [/access token/i, "the sign-in was not accepted"],
  [/system is busy|spike arrest/i, "M-Pesa is busy"],
];

/** Why M-Pesa refused a prompt, safe to log: a code and our own words, never its reply, which could hold client details. */
export function promptRefusal(error: unknown): { code?: string; reason: string } | undefined {
  if (!(error instanceof HttpClientError) || error.status === undefined) return undefined;
  const { errorCode, errorMessage } = (error.responseBody ?? {}) as { errorCode?: unknown; errorMessage?: unknown };
  const code = typeof errorCode === "string" && /^\d{3}(\.\d{1,4}){1,3}$/.test(errorCode) ? errorCode : undefined;
  const known = typeof errorMessage === "string" ? REASONS.find(([text]) => text.test(errorMessage)) : undefined;
  return { ...(code ? { code } : {}), reason: known?.[1] ?? "unknown" };
}
