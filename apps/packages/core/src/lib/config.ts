/** The settings the shared logger needs. Each app checks its own settings in its own config.ts. */
export type Config = {
  APP_NAME: string;
  NODE_ENV: "development" | "staging" | "production" | "test";
  LOG_LEVEL: string;
  LOGTAIL_INGESTION_HOST: string;
  LOGTAIL_SOURCE_TOKEN: string;
};

/** A setting left blank (`PORT=`) counts as not set, so its default applies or it is reported as missing. */
export const withoutBlanks = (env: Record<string, string | undefined>): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(env).filter(([, value]) => value?.trim()));
