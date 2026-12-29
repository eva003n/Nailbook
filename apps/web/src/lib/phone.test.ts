import { describe, expect, it } from "vitest";
import { toKenyanPhone } from "./phone";

describe("toKenyanPhone", () => {
  it.each(["0712 345 678", "712345678", "+254 712 345 678", "254712345678", "+254 0712 345 678"])("accepts %s", (typed) => {
    expect(toKenyanPhone(typed)).toBe("254712345678");
  });
  it.each(["", "0712", "0812345678", "07123456789"])("refuses %j", (typed) => {
    expect(toKenyanPhone(typed)).toBeNull();
  });
});
