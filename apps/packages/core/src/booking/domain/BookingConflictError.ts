export class BookingConflictError extends Error {
  constructor() {
    super("BookingConflict");
    this.name = "BookingConflictError";
  }
}

/**
 * Did PostgreSQL refuse this write because a technician's time overlaps?
 * 23P01 is "exclusion_violation". The driver adapter wraps the original error
 * differently depending on the query, so look for it anywhere in the chain.
 */
export function isOverlapError(error: unknown): boolean {
  return mentions(error, ["23P01", "calendar_entries_no_overlap"]);
}

/** Deadlock or serialization failure: nothing was saved, so trying again is safe. */
export function isRetryableError(error: unknown): boolean {
  return mentions(error, ["40P01", "40001", "P2034"]);
}

/** A booking reference that was already used. */
export function isDuplicateReferenceError(error: unknown): boolean {
  return mentions(error, ["P2002"]) && mentions(error, ["reference"]);
}

function mentions(error: unknown, needles: string[], depth = 0): boolean {
  if (depth > 5 || error === null || error === undefined) return false;
  if (typeof error === "string") return needles.some((n) => error.includes(n));
  if (typeof error !== "object") return false;
  return Object.getOwnPropertyNames(error)
    .filter((key) => key !== "stack")
    .some((key) => mentions((error as Record<string, unknown>)[key], needles, depth + 1));
}
