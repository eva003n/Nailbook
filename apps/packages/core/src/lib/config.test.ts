import { describe, expect, it } from "vitest";
import { withoutBlanks } from "./config.js";

describe("withoutBlanks", () => {
  it("drops blank settings and keeps the rest", () => {
    expect(withoutBlanks({ PORT: "", NODE_ENV: "  ", APP_NAME: "Nailbook", LOG_LEVEL: undefined })).toEqual({ APP_NAME: "Nailbook" });
  });
});
