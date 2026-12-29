import { log } from "./logger.js";
import { queueRedis } from "./redis.js";

/** Live update for open staff screens. The API passes it on. Losing one is harmless. */
export async function publishEvent(event: string, data: Record<string, unknown>): Promise<void> {
  try {
    await queueRedis.publish("events", JSON.stringify({ event, data }));
  } catch (error) {
    log.warn({ event: "events.publish_failed", name: event, error: String(error) }, "Could not publish live update");
  }
}
