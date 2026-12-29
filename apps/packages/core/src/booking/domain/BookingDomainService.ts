import { randomInt } from "node:crypto";
import type { BusinessHoursData, ServiceData } from "../types.js";
import { BookingPolicy, BusinessClosedError } from "./BookingPolicy.js";

export class ServiceInactiveError extends Error {
  constructor(message?: string) {
    super(message || "ServiceInactive");
    this.name = "ServiceInactiveError";
  }
}

export class CustomerNotFoundError extends Error {
  constructor(readonly customerId: string) {
    super("CustomerNotFound");
    this.name = "CustomerNotFoundError";
  }
}

export class BookingMissingError extends Error {
  constructor(readonly bookingId: string) {
    super("BookingMissing");
    this.name = "BookingMissingError";
  }
}

export class BookingTransitionError extends Error {
  constructor(readonly currentStatus: string, readonly action: string) {
    super(`Cannot ${action} a booking in ${currentStatus} status`);
    this.name = "BookingTransitionError";
  }
}

/** The client hasn't accepted the salon's rules, or they changed since the page was opened. */
export class RulesNotAcceptedError extends Error {
  constructor() {
    super("The client must accept the current booking rules");
    this.name = "RulesNotAcceptedError";
  }
}

export class BookingPastDateError extends Error {
  constructor() {
    super("The selected time is in the past");
    this.name = "BookingPastDateError";
  }
}

/** Statuses that hold a technician's time and can still change. RESCHEDULED only exists on old bookings. */
export const OPEN_STATUSES = ["PENDING", "APPROVED", "RESCHEDULED"];

/** Easy to read aloud, and unique in the database. */
export function generateReference(): string {
  return `WN-${new Date().getFullYear()}-${String(randomInt(100_000)).padStart(5, "0")}`;
}

/** Business rules only: no database access. */
export const BookingDomainService = {
  /** Price and duration are copied onto the booking, so later changes don't affect it. */
  totals(requestedIds: string[], services: ServiceData[]): { durationMinutes: number; priceKes: number } {
    const usable = services.filter((s) => s.isActive && !s.deletedAt);
    if (requestedIds.length === 0 || usable.length !== requestedIds.length) throw new ServiceInactiveError();
    return {
      durationMinutes: usable.reduce((sum, s) => sum + s.durationMinutes, 0),
      priceKes: usable.reduce((sum, s) => sum + s.priceKes, 0),
    };
  },

  assertBookableTime(start: Date, durationMinutes: number, hours: BusinessHoursData | null): void {
    if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) throw new BookingPastDateError();
    BookingPolicy.assertSlotAlignment(start);
    if (!hours) throw new BusinessClosedError();
    BookingPolicy.assertWithinBusinessHours(start, new Date(start.getTime() + durationMinutes * 60_000), hours);
  },

  assertOpen(status: string, action: string): void {
    if (!OPEN_STATUSES.includes(status)) throw new BookingTransitionError(status, action);
  },
};
