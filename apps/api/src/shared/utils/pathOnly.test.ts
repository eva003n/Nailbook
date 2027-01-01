import { expect, it } from "vitest";
import { pathOnly } from "./pathOnly.js";

it("drops everything after the question mark", () => {
  expect(pathOnly("/api/v1/public/bookings/WN-1?phone=%2B254700000001")).toBe("/api/v1/public/bookings/WN-1");
  expect(pathOnly("/api/v1/customers")).toBe("/api/v1/customers");
});
