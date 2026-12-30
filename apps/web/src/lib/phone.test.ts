import { describe, expect, it } from "vitest";
import { tidyPhone, toKenyanPhone } from "./phone";

describe("toKenyanPhone", () => {
  it.each(["0712 345 678", "712345678", "+254 712 345 678", "254712345678", "+254 0712 345 678"])("accepts %s", (typed) => {
    expect(toKenyanPhone(typed)).toBe("254712345678");
  });
  it.each(["", "0712", "0812345678", "07123456789", "+1 712 345 67", "+44 7123 456789"])("refuses %j", (typed) => {
    expect(toKenyanPhone(typed)).toBeNull();
  });
});

it("a saved number goes back into a field without its country code", () => {
  expect(tidyPhone("254712345678")).toBe("712 345 678");
});
