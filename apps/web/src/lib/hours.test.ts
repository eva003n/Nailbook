import { describe, expect, it } from "vitest";
import { hoursSummary, type DayHours } from "./hours";

const week = (over: Partial<Record<number, Partial<DayHours>>> = {}): DayHours[] =>
  [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, start: "07:00", end: "19:00", open: dayOfWeek !== 0, ...over[dayOfWeek] }));

describe("hoursSummary", () => {
  it("joins days with the same hours, starting on Monday", () => {
    expect(hoursSummary(week(), "Closed")).toEqual([
      { days: "Monday to Saturday", hours: "7:00 AM to 7:00 PM" },
      { days: "Sunday", hours: "Closed" },
    ]);
  });
  it("splits when one day differs", () => {
    expect(hoursSummary(week({ 3: { end: "12:00" } }), "Off").map((g) => g.days)).toEqual(["Monday to Tuesday", "Wednesday", "Thursday to Saturday", "Sunday"]);
  });
});
