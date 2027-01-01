import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest", // need for custom push event handling
      srcDir: "src",
      filename: "sw.ts",
      // Shows nothing to the user: it lets useAutoUpdate pick a safe moment to
      // update. "autoUpdate" would reload in the middle of a form.
      registerType: "autoUpdate",
      injectRegister: false,

      injectManifest: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        // Only the install window uses these, so don't download them for offline use
        globIgnores: ["images/screenshots/**"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB
      },
      showMaximumFileSizeToCacheInBytesWarning: true,

      // configurations for the generated manifest file
      manifest: {
        id: "/",
        name: "Nailbook",
        short_name: "Nailbook",
        description:
          "Run the salon's day from one place. See who is next, approve bookings, plan each technician's day, serve walk-ins in turn, and keep track of clients, deposits and M-Pesa payments.",
        //display_override: ["window-controls-overlay"], // make the app more native by inserting app content in title bar
        display: "standalone",
        orientation: "portrait",
        theme_color: "#FBF8F9",
        background_color: "#FBF8F9",
        lang: "en-KE",
        categories: ["business", "lifestyle"],
        start_url: "/admin/dashboard",
        scope: "/admin/",
        launch_handler: {
          client_mode: "focus-existing",
        },
        handle_links: "preferred",
        icons: [
          {
            src: "/icons/favicon/pwa-64x64.png",
            sizes: "64x64",
            type: "image/png",
            purpose: "any",
          },

          {
            src: "/icons/favicon/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icons/favicon/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icons/favicon/pwa-maskable-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/icons/favicon/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],

        /**
         * Shown in the browser's install window. Cut from docs/screenshots.
         * At most 8, PNG or JPEG, each side 320px-3840px.
         * Pictures with the same form_factor must have the same aspect ratio,
         * or the browser leaves them out.
         * Android phones and tablets show "narrow", computers show "wide".
         */
        screenshots: [
          {
            src: "/images/screenshots/mobile/today.png",
            sizes: "780x1688",
            type: "image/png",
            form_factor: "narrow",
            label: "Today: who is next and what needs a decision",
          },
          {
            src: "/images/screenshots/mobile/calendar.png",
            sizes: "780x1688",
            type: "image/png",
            form_factor: "narrow",
            label: "Calendar: each technician's day",
          },
          {
            src: "/images/screenshots/mobile/bookings.png",
            sizes: "780x1688",
            type: "image/png",
            form_factor: "narrow",
            label: "Bookings: every visit, with its payment",
          },
          {
            src: "/images/screenshots/mobile/walk-ins.png",
            sizes: "780x1688",
            type: "image/png",
            form_factor: "narrow",
            label: "Walk-ins: whose turn it is",
          },
          {
            src: "/images/screenshots/desktop/today.png",
            sizes: "1920x1350",
            type: "image/png",
            form_factor: "wide",
            label: "Today: who is next and what needs a decision",
          },
          {
            src: "/images/screenshots/desktop/calendar.png",
            sizes: "1920x1350",
            type: "image/png",
            form_factor: "wide",
            label: "Calendar: each technician's day",
          },
          {
            src: "/images/screenshots/desktop/bookings.png",
            sizes: "1920x1350",
            type: "image/png",
            form_factor: "wide",
            label: "Bookings: every visit, with its payment",
          },
          {
            src: "/images/screenshots/desktop/walk-ins.png",
            sizes: "1920x1350",
            type: "image/png",
            form_factor: "wide",
            label: "Walk-ins: whose turn it is",
          },
        ],

        shortcuts: [
          {
            name: "Dashboard",
            url: "/admin/dashboard",
            icons: [
              {
                src: "/icons/shortcuts/layout-dashboard-96x96.png",
                sizes: "96x96",
                type: "image/png",
              },
            ],
          },
          {
            name: "Bookings",
            url: "/admin/bookings",
            icons: [
              {
                src: "/icons/shortcuts/calendar-96x96.png",
                sizes: "96x96",
                type: "image/png",
              },
            ],
          },
          {
            name: "Payments",
            url: "/admin/payments",
            icons: [
              {
                src: "/icons/shortcuts/credit-card-96x96.png",
                sizes: "96x96",
                type: "image/png",
              },
            ],
          },
          {
            name: "Customers",
            url: "/admin/customers",
            icons: [
              {
                src: "/icons/shortcuts/users-96x96.png",
                sizes: "96x96",
                type: "image/png",
              },
            ],
          },
          {
            name: "Settings",
            url: "/admin/settings",
            icons: [
              {
                src: "/icons/shortcuts/settings-96x96.png",
                sizes: "96x96",
                type: "image/png",
              },
            ],
          },
        ],
      },

      devOptions: {
        // make service worker available on dev
        enabled: true,
        navigateFallback: "index.html",
        // suppressWarnings: true,
        type: "module",
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },

  server: {
    host: true,
  },
});
