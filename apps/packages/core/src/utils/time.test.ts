import { describe, expect, it } from "vitest";
import { addDays, formatNairobi, fromNairobi, nairobiDate, nairobiDayBounds, nairobiTime, nairobiWeekday } from "./time.js";

describe("Nairobi time", () => {
  it("07:00 in Nairobi is 04:00 UTC", () => {
    expect(fromNairobi("2027-01-14", "07:00").toISOString()).toBe("2027-01-14T04:00:00.000Z");
  });
  it("just after midnight belongs to the new Nairobi day", () => {
    const at = new Date("2027-01-13T21:30:00.000Z"); // 00:30 on Thursday 14th
    expect(nairobiDate(at)).toBe("2027-01-14");
    expect(nairobiTime(at)).toBe("00:30");
    expect(nairobiWeekday(at)).toBe(4);
  });
  it("a day runs from 21:00 UTC to 21:00 UTC", () => {
    const { start, end } = nairobiDayBounds("2027-01-14");
    expect([start.toISOString(), end.toISOString()]).toEqual(["2027-01-13T21:00:00.000Z", "2027-01-14T21:00:00.000Z"]);
  });
  it("adds days across a month end and formats for clients", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(formatNairobi(new Date("2027-01-14T11:00:00.000Z"))).toBe("Thu 14 Jan, 2:00 PM");
  });
});
