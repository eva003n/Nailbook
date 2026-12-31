import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import type { PubSubEvent } from "@nailbook/core";
import { logger, subscriber } from "../../../shared/lib/index.js";
import { asyncHandler } from "../../../shared/utils/asyncHandler.js";

const log = logger.child({ module: "events" });

/** One entry per open connection: a person can have several tabs and devices. */
const clients = new Map<string, { userId: string; res: Response }>();

void subscriber.subscribe("events");
subscriber.on("message", (_channel, message) => {
  const { event, data } = JSON.parse(message) as PubSubEvent;
  // Meant for us, not for the screens: this person was logged out.
  if (event === "session.ended") {
    const { userId } = data as { userId: string };
    for (const client of clients.values()) if (client.userId === userId) client.res.end();
    return;
  }
  for (const { res } of clients.values()) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
});

/** Open staff screens call this at every ping, which renews the login. */
export const keepSignedIn = (_req: Request, res: Response): void => {
  res.status(204).end();
};

export const connectSse = asyncHandler(async (req: Request, res: Response) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // stop reverse proxies from holding messages back
  });
  res.write(`event: connected\ndata: {"userId":"${req.user.userId}"}\n\n`);

  const id = randomUUID();
  clients.set(id, { userId: req.user.userId, res });
  const ping = setInterval(() => res.write("event: ping\ndata: {}\n\n"), 30_000);
  log.debug({ event: "sse.client.connected", clients: clients.size }, "SSE client connected");

  req.on("close", () => {
    clearInterval(ping);
    clients.delete(id);
    log.debug({ event: "sse.client.disconnected", clients: clients.size }, "SSE client disconnected");
  });
});
