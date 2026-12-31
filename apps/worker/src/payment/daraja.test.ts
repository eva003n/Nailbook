import { expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({ DARAJA_CALLBACK_URL: "" }));
vi.mock("../lib/config.js", () => ({ _config: config }));
vi.mock("../lib/mpesa-httpclient.js", () => ({ mpesaHttpClient: {} }));
import { callbackUrlFor } from "./daraja.js";

it.each([
  ["https://salon.example.com/api/v1/webhooks/daraja", "https://salon.example.com/api/v1/webhooks/daraja/a1"],
  ["https://salon.example.com/api/v1/webhooks/daraja/", "https://salon.example.com/api/v1/webhooks/daraja/a1"],
  ["https://salon.example.com/daraja?key=x", "https://salon.example.com/daraja/a1?key=x"],
])("adds the attempt's ID to %s", (address, expected) => {
  config.DARAJA_CALLBACK_URL = address;
  expect(callbackUrlFor("a1")).toBe(expected);
});
