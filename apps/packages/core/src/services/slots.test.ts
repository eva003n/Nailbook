/** The rules for offering times. The API integration tests cover them with a real database. */
import { describe, expect, it } from "vitest";
import { currentPayment } from "../payment/bookingPayments.js";
import { fitsSnugly, hasFreeChair, isFree, type TechnicianDay } from "./availability.js";
import { bookingRules, DEFAULT_RULES, depositFor } from "./settings.js";

const at = (hour: number, minute = 0) => (hour * 60 + minute) * 60_000;
/** 8:00 to 19:00 with lunch at 13:00. */
const day = (busy: Array<[number, number]> = []): TechnicianDay => ({
  id: "t1", name: "Aisha", opens: at(8), closes: at(19), load: 0,
  busy: [{ start: at(13), end: at(14) }, ...busy.map(([start, end]) => ({ start, end }))],
});
const online = { cleanUpMinutes: 15, online: true };
const staff = { cleanUpMinutes: 15, online: false };

describe("isFree", () => {
  it("online, clean-up must also end by closing time", () => {
    expect(isFree(day(), at(18), 60, online)).toBe(false);
    expect(isFree(day(), at(17, 45), 60, online)).toBe(true);
    expect(isFree(day(), at(18), 60, staff)).toBe(true);
  });
  it("clean-up may not run into lunch", () => {
    expect(isFree(day(), at(12), 60, staff)).toBe(false);
    expect(isFree(day(), at(11, 45), 60, staff)).toBe(true);
  });
});

describe("fitsSnugly", () => {
  it("suggests the start and end of the day, and times next to lunch", () => {
    const suggested = [at(8), at(11, 45), at(14), at(17, 45)];
    for (const start of suggested) expect(fitsSnugly(day(), start, 60, online)).toBe(true);
    for (const start of [at(8, 15), at(10), at(15)]) expect(fitsSnugly(day(), start, 60, online)).toBe(false);
  });
  it("suggests times touching another booking", () => {
    const booked = day([[at(10), at(11, 15)]]);
    expect(fitsSnugly(booked, at(8, 45), 60, online)).toBe(true); // clean-up ends at 10:00
    expect(fitsSnugly(booked, at(11, 15), 60, online)).toBe(true);
    expect(fitsSnugly(booked, at(8, 30), 60, online)).toBe(false);
  });
});

describe("hasFreeChair", () => {
  const visit = (start: number, end: number) => ({ start, end });
  it("counts chairs in use at the busiest moment, not visits in the period", () => {
    const oneAfterAnother = [visit(at(9), at(10)), visit(at(10), at(11))];
    expect(hasFreeChair(oneAfterAnother, 2, visit(at(9), at(11)))).toBe(true);
    expect(hasFreeChair(oneAfterAnother, 1, visit(at(9), at(11)))).toBe(false);
    expect(hasFreeChair([visit(at(9), at(11)), visit(at(10), at(12))], 2, visit(at(9, 30), at(10, 30)))).toBe(false);
  });
  it("touching visits don't share a chair", () => {
    expect(hasFreeChair([visit(at(9), at(10))], 1, visit(at(10), at(11)))).toBe(true);
  });
});

describe("deposits", () => {
  it("rounds up to a whole shilling", () => {
    expect(depositFor(1500, 50)).toBe(750);
    expect(depositFor(1555, 50)).toBe(778);
    expect(depositFor(1000, 100)).toBe(1000);
  });
  it("a new version of the rules has a new version number", () => {
    const now = bookingRules(DEFAULT_RULES);
    expect(now.text).toContain("50% deposit");
    expect(bookingRules({ ...DEFAULT_RULES, depositPercent: 30 }).version).not.toBe(now.version);
    expect(bookingRules({ ...DEFAULT_RULES, minimumNoticeMinutes: 60 }).version).toBe(now.version);
  });
  it("shows the payment that matters now", () => {
    const pay = (deposit: string, balance: string, status?: string) =>
      currentPayment([{ kind: "BALANCE", status: balance }, { kind: "DEPOSIT", status: deposit }], status)?.kind;
    expect(pay("PENDING", "PENDING")).toBe("DEPOSIT");
    expect(pay("SUCCESS", "PENDING")).toBe("BALANCE");
    expect(pay("SUCCESS", "SUCCESS")).toBe("BALANCE");
    expect(pay("REFUNDED", "PENDING", "CANCELLED")).toBe("DEPOSIT");
    expect(currentPayment([])).toBeNull();
  });
});
