import { describe, expect, it } from "vitest";
import { bestTurn, earliestStart, nextGap, planQueue, roundUpWait, whoWouldWait, type QueuePerson, type QueueTechnician, type Salon } from "./queue.js";

const at = (hour: number, minute = 0) => Date.UTC(2027, 0, 14, hour, minute);
const busy = (start: number, end: number) => ({ start, end });

const technician = (id: string, over: Partial<QueueTechnician> = {}): QueueTechnician => ({
  id, name: id, opens: at(9), closes: at(19), busy: [], load: 0, serviceIds: ["manicure", "pedicure"], ...over,
} as QueueTechnician);
const person = (id: string, over: Partial<QueuePerson> = {}): QueuePerson => ({
  id, minutes: 60, serviceIds: ["manicure"], needsChair: false, askedForId: null, ...over,
});
const salon = (technicians: QueueTechnician[], over: Partial<Salon> = {}): Salon => ({
  now: at(14), technicians, cleanUpMinutes: 15, chairs: null, chairUse: [], ...over,
});

describe("who can take a walk-in", () => {
  it("offers Njeri at 14:45 when Aisha's 15:00 booking leaves no time to clean up", () => {
    const aisha = technician("aisha", { busy: [busy(at(15), at(16, 15)), busy(at(16, 15), at(19))] });
    const njeri = technician("njeri", { busy: [busy(at(13), at(14, 45))] });
    expect(bestTurn(person("walkin"), salon([aisha, njeri]))).toEqual({ technicianId: "njeri", start: at(14, 45) });
  });

  it("uses the chair of a 14:00 no-show from 14:30, before the 17:00 booking", () => {
    const aisha = technician("aisha", { busy: [busy(at(17), at(18, 15))] });
    expect(bestTurn(person("walkin"), salon([aisha], { now: at(14, 30) }))).toEqual({ technicianId: "aisha", start: at(14, 30) });
  });

  it("fits a gap exactly, but not one a minute shorter", () => {
    const next = (start: number) => earliestStart(technician("aisha", { busy: [busy(start, at(19))] }), person("w"), salon([]));
    expect(next(at(15, 15))).toBe(at(14));
    expect(next(at(15, 14))).toBeNull();
  });

  it("needs the clean-up to end by closing time", () => {
    const start = (closes: number) => earliestStart(technician("aisha", { closes }), person("w"), salon([]));
    expect(start(at(15, 15))).toBe(at(14));
    expect(start(at(15, 10))).toBeNull();
  });

  it("waits for a technician who starts work later", () => {
    expect(earliestStart(technician("aisha", { opens: at(15) }), person("w"), salon([]))).toBe(at(15));
  });

  it("picks the lightest day when two can start together", () => {
    expect(bestTurn(person("w"), salon([technician("aisha", { load: 120 }), technician("njeri", { load: 60 })]))?.technicianId).toBe("njeri");
  });

  it("only offers someone who does every service", () => {
    expect(bestTurn(person("w", { serviceIds: ["manicure", "gel"] }), salon([technician("aisha")]))).toBeNull();
  });

  it("waits for the person they asked for, even when someone else is free", () => {
    const technicians = [technician("aisha", { busy: [busy(at(13), at(16))] }), technician("njeri")];
    expect(bestTurn(person("w", { askedForId: "aisha" }), salon(technicians))).toEqual({ technicianId: "aisha", start: at(16) });
  });

  it("waits for a pedicure chair", () => {
    const full = salon([technician("aisha")], { chairs: 1, chairUse: [busy(at(13, 30), at(14, 45))] });
    expect(bestTurn(person("w", { serviceIds: ["pedicure"], needsChair: true }), full)?.start).toBe(at(14, 45));
    expect(bestTurn(person("w"), full)?.start).toBe(at(14));
  });
});

describe("the waiting list", () => {
  it("serves people in the order they came", () => {
    const { turns } = planQueue([person("first"), person("second")], salon([technician("aisha")]));
    expect(turns.get("first")?.start).toBe(at(14));
    expect(turns.get("second")?.start).toBe(at(15, 15));
  });

  it("lets a short visit use a gap the person ahead can't, without delaying them", () => {
    // Free 14:00–15:00, then from 16:00. The long visit has to wait for 16:00.
    const aisha = salon([technician("aisha", { busy: [busy(at(15), at(16))] })]);
    const long = person("long", { minutes: 90 });
    const short = person("short", { minutes: 45 });
    const { turns } = planQueue([long, short], aisha);
    expect(turns.get("long")?.start).toBe(at(16));
    expect(turns.get("short")?.start).toBe(at(14));
    expect(whoWouldWait([long], short, { technicianId: "aisha", start: at(14) }, aisha)).toBeNull();
  });

  it("names the person who would wait longer", () => {
    const one = salon([technician("aisha")]);
    expect(whoWouldWait([person("first")], person("second"), { technicianId: "aisha", start: at(14) }, one)).toBe("first");
  });

  it("nobody waits longer when a colleague is just as free", () => {
    const two = salon([technician("aisha"), technician("njeri")]);
    expect(whoWouldWait([person("first")], person("second"), { technicianId: "njeri", start: at(14) }, two)).toBeNull();
  });

  it("says there is no time left rather than guessing", () => {
    expect(planQueue([person("w")], salon([technician("aisha")], { now: at(18) })).turns.get("w")).toBeNull();
  });
});

it("rounds a wait up to 5 minutes", () => {
  expect(roundUpWait(at(14, 41))).toBe(at(14, 45));
  expect(roundUpWait(at(14, 45))).toBe(at(14, 45));
});

it("finds the next free time and what ends it", () => {
  const aisha = technician("aisha", { busy: [busy(at(15), at(16)), busy(at(13), at(14, 30))] });
  expect(nextGap(aisha, at(14))).toEqual({ from: at(14, 30), until: at(15), closes: false });
  expect(nextGap(aisha, at(16))).toEqual({ from: at(16), until: at(19), closes: true });
  expect(nextGap(aisha, at(19))).toBeNull();
});
