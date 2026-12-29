/**
 * Development reads `.env`, then `.env.development`. Everything else gets its
 * settings from the environment.
 *
 * Tests must never read `.env`: they empty the database they connect to, and
 * that file may point at a real one. They use `.env.test` or the environment.
 */
if ((process.env.NODE_ENV || "development") === "development") {
  const { config } = await import("dotenv");
  config({ path: `${process.cwd()}/.env`, override: true });
  config({ path: `${process.cwd()}/.env.development`, override: true });
}
