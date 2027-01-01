import { describe, expect, it } from "vitest";
import { hideClientDetails } from "./hideClientDetails.js";

describe("hideClientDetails", () => {
  it.each(["254700000001", "+254700000001", "+254 700 000 001", "0700000001", "0110000001"])("hides the phone number %s", (phone) => {
    expect(hideClientDetails(`{"error":"failed for ${phone}"}`)).toBe('{"error":"failed for [phone hidden]"}');
  });

  it("hides email addresses", () => {
    expect(hideClientDetails('{"to":"client.one@example.co.ke"}')).toBe('{"to":"[email hidden]"}');
  });

  it("hides the end of an M-Pesa checkout ID that may hold the number", () => {
    expect(hideClientDetails("timeout.ws_CO_01012027195211782700000001")).toBe("timeout.ws_CO_01012027195211782[hidden]");
  });

  it.each([
    '"jobId":"stkpush.d8231534-b242-46be-b437-6e9785168d9f.1798833131782"',
    '"bookingId":"00000000-0000-4000-8000-a0712345678b"',
    '"checkoutRequestId":"ws_CO_08072024150000000"',
    '"time":"01/01/2027 07:54:03.032 PM","amount":250',
    "node_modules/.pnpm/axios@1.18.1_debug@4.4.3/node_modules/axios/lib/core/Axios.js:41:14",
  ])("leaves %s alone", (text) => {
    expect(hideClientDetails(text)).toBe(text);
  });
});
