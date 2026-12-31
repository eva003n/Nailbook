import { dirname, join } from "path";
import { defineConfig, env } from "prisma/config";
import { fileURLToPath } from "url";
import { loadEnv } from "./load-env";

const __dirName = dirname(fileURLToPath(import.meta.url));

const environment = await loadEnv();

// These can erase data, so they are for a developer's own database only
const ERASING = ["migrate reset", "migrate dev", "db push"];
const command = process.argv.slice(2).filter((arg) => !arg.startsWith("-")).join(" ");
const erasing = ERASING.find((name) => command.startsWith(name));
if (environment === "production" && erasing) {
  throw new Error(`"prisma ${erasing}" can erase data, so it is blocked in production. To add tables there, use "prisma migrate deploy". To work on your own database, set NODE_ENV=development in .env`);
}

export default defineConfig({
  schema: join(__dirName, "schema.prisma"),
  datasource: {
    url: env("DATABASE_URL"),
  },
  migrations: {
    path: "migrations",
    seed: `tsx prisma/seed.ts`,
  },
});
