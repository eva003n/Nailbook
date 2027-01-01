import { beforeEach, describe, expect, it, vi } from "vitest";
// Loaded once up front, so the first test does not spend its time limit on it.
import "@nailbook/core";

// Never blank NODE_ENV here: that would load the real settings files.
const VALID = {
  NODE_ENV: "staging",
};

const load = async (changes: Record<string, string | undefined> = {}) => {
  for (const [name, value] of Object.entries({ ...VALID, ...changes })) vi.stubEnv(name, value);
  vi.resetModules();
  return (await import("./config.js"))._config;
};

describe("worker settings", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("uses the defaults for blank optional settings", async () => {
    expect(await load({ APP_NAME: "", LOG_LEVEL: "", AT_API_KEY: "", VAPID_PUBLIC_KEY: "" })).toMatchObject({ APP_NAME: "Nailbook", LOG_LEVEL: "info", AT_API_KEY: "", VAPID_PUBLIC_KEY: "" });
  });

  it("drops quotes and spaces pasted around a value, but not ones inside it", async () => {
    expect(await load({ DARAJA_SHORTCODE: ' "000000" ', DARAJA_PASSKEY: "'test-passkey'\n", SALON_NAME: '"Wanny\'s Nails"' }))
      .toMatchObject({ DARAJA_SHORTCODE: "000000", DARAJA_PASSKEY: "test-passkey", SALON_NAME: "Wanny's Nails" });
  });

  it.each([
    "DATABASE_URL", "REDIS_URL", "DARAJA_BASE_URL", "DARAJA_CONSUMER_KEY", "DARAJA_CONSUMER_SECRET",
    "DARAJA_SHORTCODE", "DARAJA_PASSKEY", "DARAJA_CALLBACK_URL",
  ])("won't start without %s", async (name) => {
    await expect(load({ [name]: undefined })).rejects.toThrow("Invalid environment variables");
    await expect(load({ [name]: "" })).rejects.toThrow("Invalid environment variables");
  });

  it.each([
    ["DATABASE_URL", "your database url"],
    ["REDIS_URL", "localhost"],
    ["DARAJA_CALLBACK_URL", "example"],
    ["DARAJA_SHORTCODE", "my paybill"],
    ["DARAJA_PASSKEY", "\"\""],
  ])("won't start when %s is %s", async (name, value) => {
    await expect(load({ [name]: value })).rejects.toThrow("Invalid environment variables");
  });
});
