import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.{test,spec}.{js,ts}"],
    clearMocks: true,
    restoreMocks: true,
    env: {
      // Fake values so ./src/lib/config.ts's zod validation passes without
      // touching the real .env (TESTING.md §9.6 — never real credentials in
      // test fixtures). NODE_ENV="staging" (not "development") so config.ts
      // skips its dotenv-load branch entirely, and (not "production") so
      // the logger doesn't try to stand up file/Logtail transports.
      NODE_ENV: "staging",
      REDIS_URL: "redis://test-fake-host:6379",
      DATABASE_URL: "postgresql://test:test@test-fake-host:5432/test",
      AT_USERNAME: "sandbox",
      AT_API_KEY: "test-fake-sms-key",
      EMAIL_FROM: "Salon <test@example.com>",
      VAPID_SUBJECT: "mailto:test@example.com",
      VAPID_PUBLIC_KEY: "test-fake-public",
      VAPID_PRIVATE_KEY: "test-fake-private",
      DARAJA_CONSUMER_KEY: "test-fake-daraja-key",
      DARAJA_CONSUMER_SECRET: "test-fake-daraja-secret",
      DARAJA_SHORTCODE: "000000",
      DARAJA_PASSKEY: "test-fake-daraja-passkey",
      DARAJA_STK_PUSH_URL: "/mpesa/stkpush/v1/processrequest",
      DARAJA_STK_QUERY_URL: "/mpesa/stkpushquery/v1/query",
      DARAJA_BASE_URL: "https://test-fake-daraja.example.com",
      DARAJA_CALLBACK_URL: "https://test-fake-salon.example.com/api/v1/webhooks/daraja",
      RESEND_API_KEY: "test-fake-resend-key",
    },
  },
});
