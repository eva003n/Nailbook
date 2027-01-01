/**
 * Nailbook — Service Worker
 *
 * Handles:
 *  - Push notification display and click handling
 *  - Push subscription change refresh
 *  - Basic offline fallback
 */

import {
  precacheAndRoute,
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
} from "workbox-precaching";
import { clientsClaim } from "workbox-core";
import { offlineFallback } from "workbox-recipes";
import { registerRoute, NavigationRoute } from "workbox-routing";
import { alertUrl, readPush, vapidKey } from "./lib/push";

// This tells TS this file runs in service worker context not DOM
declare let self: ServiceWorkerGlobalScope & {
  // __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// Remove old pre-caches from previous service worker so storage doesn't grow unbounded across deploys
cleanupOutdatedCaches();
/* __________ Pre-caching __________ */
// __WB_MANIFEST replaced at build time by vite/workbox
// with real array of { url, revision } for every asset matched
// by injectManifest.globPatterns in vite.config.ts.
// You never populate this array yourself
//
// The web app manifest is left out so the browser always gets it from the site.
// A saved copy would show old install pictures until the next version takes over.
precacheAndRoute(
  self.__WB_MANIFEST.filter(
    (entry) => (typeof entry === "string" ? entry : entry.url) !== "manifest.webmanifest",
  ),
);

// new service worker claims existing clients
clientsClaim();

// serve the precatche index.html for any navigation request that isn;t already matched by a more specific route
const handler = createHandlerBoundToURL("/index.html");
const navigationRoute = new NavigationRoute(handler, {
  // Don't hijack navigations meant for real API/asset routes
  denylist: [/^\/api\//, /\.[a-z0-9]+$/i], // exclude /api/* and anything with a file extension
});
registerRoute(navigationRoute);

offlineFallback({
  pageFallback: "/offline.html",
});

// Fired once after service worker is registered and the browser has downloaded and parse it
// it will only be fire again when the service worker is updated

self.addEventListener("install", () => {
  // No self.skipWaiting() here. The new worker installs and
  // sits in "waiting" until useAutoUpdate activates it on a page change,
  // via the SKIP_WAITING message.
});

// ─── Activate: clean old caches(avoid exceeding storage qoutas) ────────────────────────────────
self.addEventListener("activate", () => {
  // clientsClaim() lets this worker take control of already-open
  // tabs immediately after activation, without needing a hard reload
  // to "adopt" them. Combined with controllerchange + reload on the
  // client side (see useAutoUpdate), this moves the app to the new version.
  // (new service worker)Take control of all clients immediately(triggers controllerchange event on navigator.serviceWorker on affected clients)
  // event.waitUntil();
});

// ─── Activate the waiting version when useAutoUpdate asks ──────
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting(); // activate immediately
  }
});

// ─── Push: show the alert ──────────────────────────────────────
self.addEventListener("push", (event) => {
  const { title, options } = readPush(event.data?.text());
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      // A dot on the app icon where that is supported. The open app sets the exact count.
      "setAppBadge" in self.navigator ? self.navigator.setAppBadge().catch(() => undefined) : undefined,
    ]),
  );
});

// ─── Alert tapped: open its page ───────────────────────────────
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = alertUrl(event.notification.data, self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Other open pages are left alone: someone may be halfway through a form.
      const open = windows.find((w) => new URL(w.url).pathname === new URL(url).pathname);
      await (open ? open.focus() : self.clients.openWindow(url));
    })(),
  );
});

// ─── The browser replaced this device's subscription ───────────
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const subscription =
        event.newSubscription ??
        (await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidKey(import.meta.env.VITE_VAPID_PUBLIC_KEY),
        }));
      const { endpoint, keys } = subscription.toJSON();
      await fetch(`${import.meta.env.VITE_API_URL}/push-subscriptions/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oldEndpoint: event.oldSubscription?.endpoint,
          newSubscription: { endpoint, p256dh: keys?.p256dh, auth: keys?.auth },
        }),
      });
    })(),
  );
});
