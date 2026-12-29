import { publishEvent } from "./events.js";
import { redis } from "./redis.js";

/** Nobody stays logged in longer than this, so a logout marker never has to outlive it. */
export const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;

const key = (userId: string) => `auth:logged-out-before:${userId}`;

/** Logs a person out on every device. Sessions started at or after `at` still work. */
export async function endSessions(userId: string, at = Date.now()): Promise<void> {
  await redis.set(key(userId), at, "PX", SESSION_LIFETIME_MS);
  // Closes their live updates too: those connections were checked only when they opened.
  await publishEvent("session.ended", { userId });
}

export async function isSessionEnded(userId: string, startedAt = 0): Promise<boolean> {
  const endedBefore = await redis.get(key(userId));
  return endedBefore !== null && startedAt < Number(endedBefore);
}
