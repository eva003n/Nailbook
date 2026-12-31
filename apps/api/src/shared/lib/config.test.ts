import { beforeEach, describe, expect, it, vi } from "vitest";
// Loaded once up front, so the first test does not spend its time limit on it.
import "@nailbook/core";

// Never blank NODE_ENV here: that would load the real settings files.
const VALID = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/fake_test",
  REDIS_URL: "redis://localhost:6379/1",
  PASSWORD_PEPPER: "abcd1234",
  CORS_ORIGIN: "http://localhost:5173",
  COOKIE_SECRET: "secret",
};

const load = async (changes: Record<string, string | undefined> = {}) => {
  for (const [name, value] of Object.entries({ ...VALID, ...changes })) vi.stubEnv(name, value);
  vi.resetModules();
  return (await import("./config.js"))._config;
};

describe("API settings", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("uses the defaults for blank optional settings", async () => {
    expect(await load({ PORT: "", APP_NAME: "", LOG_LEVEL: "" })).toMatchObject({ PORT: 8000, APP_NAME: "Nailbook", LOG_LEVEL: "info" });
  });

  it.each(["DATABASE_URL", "REDIS_URL", "PASSWORD_PEPPER", "CORS_ORIGIN", "COOKIE_SECRET"])("won't start without %s", async (name) => {
    await expect(load({ [name]: undefined })).rejects.toThrow("Invalid environment variables");
    await expect(load({ [name]: "" })).rejects.toThrow("Invalid environment variables");
  });

  it.each([
    ["DATABASE_URL", "your_postgresql_url"],
    ["REDIS_URL", "your_redis_url"],
    ["PASSWORD_PEPPER", "not-hex"],
    ["CORS_ORIGIN", "localhost:5173"],
    ["COOKIE_SECRET", "one,,two"],
    ["PORT", "abc"],
  ])("won't start when %s is %s", async (name, value) => {
    await expect(load({ [name]: value })).rejects.toThrow("Invalid environment variables");
  });

  it("accepts several website addresses and cookie secrets", async () => {
    const lists = { CORS_ORIGIN: "https://a.example,https://b.example", COOKIE_SECRET: "new,old" };
    expect(await load(lists)).toMatchObject(lists);
  });
});
