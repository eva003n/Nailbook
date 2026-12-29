/** Turns what the server sends into the alert staff see. Used by the service worker, so it can't touch the page. */

const HOME = "/admin/dashboard";
const ICON = "/icons/192.png";

export interface PushAlert {
  title: string;
  options: NotificationOptions & { data: { url: string } };
}

const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);
const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/** Browsers require an alert for every push, so an unreadable message still shows something useful. */
export function readPush(payload: string | undefined): PushAlert {
  let message: Record<string, unknown> = {};
  try {
    message = record(JSON.parse(payload ?? ""));
  } catch {
    // Not our format: the defaults below apply.
  }
  const tag = text(message.tag);
  return {
    title: text(message.title) ?? "Nailbook",
    options: {
      body: text(message.body) ?? "You have a new notification.",
      icon: text(message.icon) ?? ICON,
      ...(tag ? { tag } : {}),
      data: { url: text(record(message.data).url) ?? HOME },
    },
  };
}

/** The page to open, always inside this app. */
export function alertUrl(data: unknown, origin: string): string {
  const home = new URL(HOME, origin).href;
  try {
    const url = new URL(text(record(data).url) ?? HOME, origin);
    return url.origin === origin ? url.href : home;
  } catch {
    return home;
  }
}

export function vapidKey(base64: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0))).buffer;
}
