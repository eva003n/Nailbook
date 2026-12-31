import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CORE_FOLDER = fileURLToPath(new URL("..", import.meta.url));

/**
 * `.env` says which environment to use (NODE_ENV), and that picks the file with the settings:
 * `.env.development` or `.env.production`. Returns the environment.
 *
 * - Anything already set in the terminal or container wins over the files.
 * - With no NODE_ENV anywhere, it is development.
 * - Development also takes missing settings from `.env`. Production doesn't, so a missing
 *   setting is an error instead of a quiet switch to another database.
 */
export async function loadEnv(): Promise<string> {
  const chooser = resolve(CORE_FOLDER, ".env");
  if (!process.env.NODE_ENV && existsSync(chooser)) {
    const { parse } = await import("dotenv");
    const chosen = parse(readFileSync(chooser)).NODE_ENV?.trim();
    if (chosen) process.env.NODE_ENV = chosen;
  }

  const environment = process.env.NODE_ENV || "development";
  const own = resolve(CORE_FOLDER, `.env.${environment}`);
  const files = (environment === "development" ? [own, chooser] : [own]).filter((file) => existsSync(file));

  if (files.length > 0) {
    const { config } = await import("dotenv");
    config({ path: files, quiet: true });
    console.error(`Using ${environment} settings from ${files.map((file) => basename(file)).join(", then ")}`);
  }

  const inFile = process.env.NODE_ENV || "development";
  if (inFile !== environment) {
    throw new Error(`.env.${environment} says NODE_ENV is "${inFile}". Change it to "${environment}", or remove that line`);
  }
  return environment;
}
