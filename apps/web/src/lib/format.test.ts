import { describe, expect, it } from "vitest";
import { formatPhone, phoneHref } from "./format";

describe("saved phone numbers", () => {
  it.each(["254712345678", "+254712345678", "0712345678", "712345678"])("shows %s with its country code, on one line", (saved) => {
    expect(formatPhone(saved)).toBe("+254\u00a0712\u00a0345\u00a0678");
  });
  it("leaves a number it doesn't know alone", () => {
    expect(formatPhone("12345")).toBe("12345");
  });
  it.each(["254712345678", "+254712345678", "0712345678"])("dials %s with its country code", (saved) => {
    expect(phoneHref(saved)).toBe("tel:+254712345678");
  });
});
