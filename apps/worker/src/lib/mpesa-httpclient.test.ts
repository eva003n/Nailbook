import axios, { AxiosError, type AxiosResponse } from "axios";
import { beforeEach, expect, it, vi } from "vitest";

const { error: logError } = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("./config.js", () => ({
  _config: { DARAJA_BASE_URL: "http://127.0.0.1:1", DARAJA_CONSUMER_KEY: "test-key", DARAJA_CONSUMER_SECRET: "test-secret" },
}));
vi.mock("./logger.js", () => ({ log: { error: logError, warn: vi.fn(), debug: vi.fn() } }));
vi.mock("./redis.js", () => ({ redis: { get: vi.fn().mockResolvedValue(null), setex: vi.fn() } }));

import { mpesaHttpClient } from "./mpesa-httpclient.js";

beforeEach(() => vi.restoreAllMocks());

const refused = (status: number) =>
  new AxiosError("refused", "ERR_BAD_REQUEST", undefined, undefined, { status, data: "private reply" } as AxiosResponse);

it.each([
  ["a timeout", new AxiosError("timeout", "ECONNABORTED"), "no answer in time"],
  ["a wrong key", refused(400), "refused with status 400"],
  ["no connection", new AxiosError("dns", "ENOTFOUND"), "could not connect (ENOTFOUND)"],
])("says why sign-in failed after %s", async (_, failure, reason) => {
  vi.spyOn(axios, "get").mockRejectedValue(failure);
  await expect(mpesaHttpClient.post("/prompt")).rejects.toThrow(`Could not sign in to M-Pesa: ${reason}`);
  expect(logError).toHaveBeenLastCalledWith(expect.objectContaining({ event: "mpesa.authorization.failed", reason }), expect.any(String));
  expect(JSON.stringify(logError.mock.calls)).not.toMatch(/test-key|test-secret|private reply/);
});

it("says so when the answer can't be read", async () => {
  vi.spyOn(axios, "get").mockResolvedValue({ data: "<html>" });
  await expect(mpesaHttpClient.post("/prompt")).rejects.toThrow("the answer had no usable access token");
});
