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
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB
      },
      showMaximumFileSizeToCacheInBytesWarning: true,

      // configurations for the generated manifest file
      manifest: {
        id: "/",
        name: "Nailbook",
        short_name: "Nailbook",
        description:
          "Booking management for Nailbook salon — appointments, payments, and customers in one place.\n\nThe app can be installed to the home screen of your mobile device or desktop ",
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
         * Only 8 screenshots at max
         * Only jpeg and png
         * Same form-factor must have same aspect ratio
         * Width and height within 320px-3840px
         */

        screenshots: [
          {
            src: "/images/screenshots/mobile/dashboard-758x1583.png",
            sizes: "758x1584",
            type: "image/png",
            form_factor: "narrow",
            label: "Mobile view of the dashboard in the booking management app",
          },
          {
            src: "/images/screenshots/desktop/dashboard-2880x1584.png",
            sizes: "2880x1584",
            type: "image/png",
            form_factor: "wide",
            label: "Desktop view of dashboard in the booking management app",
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
