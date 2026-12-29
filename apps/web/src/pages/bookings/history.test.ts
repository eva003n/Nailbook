import { describe, expect, it } from "vitest";
import type { Booking } from "@/lib/schemas";
import { bookingTimeline } from "./history";

const OLD = "2027-01-14T11:00:00.000Z";
const NEW = "2027-01-15T11:00:00.000Z";

const labels = (movedTo: string, actorType = "OWNER") =>
  bookingTimeline({
    createdAt: OLD,
    payments: [], statusHistory: [{ id: "h1", toStatus: "APPROVED", actorType, createdAt: OLD, metadata: { movedFrom: OLD, movedTo } }],
  } as unknown as Booking).map((row) => row.label);

describe("history of a changed booking", () => {
  it("says rescheduled when the time changed", () => {
    expect(labels(NEW, "CUSTOMER")).toContainEqual(expect.stringMatching(/^Rescheduled to .+ by the client$/));
  });

  it("says the technician changed when the time stayed the same", () => {
    expect(labels(OLD)).toContain("Technician changed by the salon");
  });
});
