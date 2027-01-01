import { expect, it } from "vitest";
import { HttpClientError } from "@nailbook/core";
import { promptRefusal } from "./refusal.js";

const refused = (body: unknown) => new HttpClientError("mpesa", 500, "Request failed with status code 500", body);

it.each([
  ["Unable to lock subscriber, a transaction is already in process for the current subscriber", "another M-Pesa prompt is still open on this phone"],
  ["Wrong credentials", "DARAJA_SHORTCODE and DARAJA_PASSKEY don't match"],
  ["Merchant does not exist", "DARAJA_SHORTCODE is wrong, or not set up for prompts"],
  ["Bad Request - Invalid CallBackURL", "DARAJA_CALLBACK_URL was not accepted"],
  ["Invalid Access Token", "the sign-in was not accepted"],
  ["System is busy. Please try again in few minutes.", "M-Pesa is busy"],
])("explains %s", (errorMessage, reason) => {
  expect(promptRefusal(refused({ errorCode: "500.001.1001", errorMessage }))).toEqual({ code: "500.001.1001", reason });
});

it("never repeats a reply it doesn't know, which could hold client details", () => {
  expect(promptRefusal(refused({ errorCode: "254700000001", errorMessage: "No account for 254700000001" }))).toEqual({ reason: "unknown" });
  expect(promptRefusal(refused("<html>"))).toEqual({ reason: "unknown" });
});

it("has nothing to say when M-Pesa never answered", () => {
  expect(promptRefusal(new HttpClientError("mpesa", undefined, "dns", undefined, "ENOTFOUND"))).toBeUndefined();
  expect(promptRefusal(new Error("Could not sign in to M-Pesa: no answer in time"))).toBeUndefined();
});
