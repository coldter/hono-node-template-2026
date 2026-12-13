import path from "node:path";

import { BRAND_DEFAULTS } from "@repo/shared/brand";
import dotenv from "dotenv";
import { z } from "zod";

// Load the single workspace root .env outside tests without overriding process env vars.
if (process.env.NODE_ENV !== "test") {
  dotenv.config({
    path: path.resolve(import.meta.dirname, "../../../.env"),
    quiet: true,
  });
}

const otlpHeadersSchema = z.record(z.string(), z.string());

export const parseOtlpHeaders = (value: string): Record<string, string> => {
  const trimmed = value.trim();

  if (trimmed.startsWith("{")) {
    const parsed = otlpHeadersSchema.safeParse(JSON.parse(trimmed));

    if (!parsed.success) {
      const headerKey = parsed.error.issues.find(
        (issue) => issue.path.length > 0
      )?.path[0];

      throw new Error(
        headerKey === undefined
          ? "JSON form must be an object of string values"
          : `header "${String(headerKey)}" must be a string`
      );
    }

    return parsed.data;
  }

  const entries: [string, string][] = [];

  for (const pair of trimmed.split(",")) {
    const separatorIndex = pair.indexOf("=");
    const key = separatorIndex > 0 ? pair.slice(0, separatorIndex).trim() : "";
    const headerValue = pair.slice(separatorIndex + 1).trim();

    if (!(key && headerValue)) {
      throw new Error(`malformed header pair "${pair.trim()}"`);
    }

    entries.push([key, headerValue]);
  }

  return Object.fromEntries(entries);
};

const booleanEnv = (defaultValue: "true" | "false") =>
  z
    .string()
    .default(defaultValue)
    .transform((val) => val === "true" || val === "1");

const optionalUrlEnv = () =>
  z.preprocess((val) => (val === "" ? undefined : val), z.url().optional());

const envSchema = z
  .object({
    APP_NAME: z.string().default(BRAND_DEFAULTS.appName),
    APP_URL: optionalUrlEnv(),
    AUTH_SINGLE_SESSION: booleanEnv("false"),
    BASE_PATH: z.string().default(""),
    BETTER_AUTH_SECRET: z.string().min(1),
    BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
    CORS_ORIGIN: z.string().transform((val) =>
      val
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    ),
    DATABASE_TEST_URL: z.string().optional(),
    DATABASE_URL: z.string().max(1000).optional(),
    DB_POOL_MAX: z.coerce.number().int().positive().default(10),
    ENABLE_DOCS: z
      .string()
      .optional()
      .transform((val) =>
        val === undefined ? undefined : val === "true" || val === "1"
      ),
    ENABLE_SIGNUP: booleanEnv("false"),
    FCM_PROVIDER: z.enum(["firebase", "console"]).default("console"),
    FIREBASE_SERVICE_ACCOUNT_KEY_BASE64: z.string().optional(),
    JOBS_ENABLED: booleanEnv("false"),
    JOBS_QUEUE_PREFIX: z.string().min(1).default("jobs"),
    JOBS_WORKER_CONCURRENCY: z.coerce.number().int().positive().default(10),
    LOG_LEVEL: z
      .enum(["error", "warn", "info", "http", "verbose", "debug", "silly"])
      .default("info"),
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    OTEL_ENABLED: booleanEnv("false"),
    OTEL_EXPORTER_OTLP_HEADERS: z
      .string()
      .optional()
      .transform((val, ctx) => {
        if (!val || val.trim() === "") {
          return;
        }

        try {
          return parseOtlpHeaders(val);
        } catch (error) {
          ctx.addIssue({
            code: "custom",
            message: `OTEL_EXPORTER_OTLP_HEADERS must be comma-separated key=value pairs (or a JSON object): ${error instanceof Error ? error.message : String(error)}`,
          });

          return z.NEVER;
        }
      }),
    OTEL_LOGS_ENDPOINT: optionalUrlEnv(),
    OTEL_METRICS_ENDPOINT: optionalUrlEnv(),
    OTEL_TRACES_ENDPOINT: optionalUrlEnv(),
    PORT: z.coerce.number().int().positive().default(3000),
    REDIS_URL: z
      .string()
      .optional()
      .transform((val) => (val && val.trim() !== "" ? val : undefined)),
    SERVER_URL: z.string().default("http://localhost:3000"),
    SKIP_DB: booleanEnv("false"),
    TRUST_PROXY: booleanEnv("false"),
  })
  .refine(
    (data) =>
      data.SKIP_DB ||
      Boolean(data.DATABASE_URL) ||
      (data.NODE_ENV === "test" && Boolean(data.DATABASE_TEST_URL)),
    {
      message: "DATABASE_URL is required unless SKIP_DB=true",
      path: ["DATABASE_URL"],
    }
  )
  .refine((data) => !data.JOBS_ENABLED || Boolean(data.REDIS_URL), {
    message: "REDIS_URL is required when JOBS_ENABLED=true",
    path: ["REDIS_URL"],
  })
  .refine(
    (data) =>
      data.FCM_PROVIDER !== "firebase" ||
      Boolean(data.FIREBASE_SERVICE_ACCOUNT_KEY_BASE64),
    {
      message:
        "FIREBASE_SERVICE_ACCOUNT_KEY_BASE64 is required when FCM_PROVIDER=firebase",
      path: ["FIREBASE_SERVICE_ACCOUNT_KEY_BASE64"],
    }
  )
  .transform((data) => ({
    ...data,
    APP_URL: (
      data.APP_URL ??
      data.CORS_ORIGIN[0] ??
      "http://localhost:3001"
    ).replace(/\/+$/u, ""),
    ENABLE_DOCS: data.ENABLE_DOCS ?? data.NODE_ENV !== "production",
  }));

type Env = z.infer<typeof envSchema>;

const isValidationSkipped =
  process.env.SKIP_ENV_VALIDATION === "true" ||
  process.env.SKIP_ENV_VALIDATION === "1" ||
  process.env.NODE_ENV === "test";

const envInput = isValidationSkipped
  ? {
      BETTER_AUTH_SECRET: "test-secret-do-not-use-in-production",
      CORS_ORIGIN: "http://localhost:3001",
      SKIP_DB: "true",
      ...process.env,
    }
  : process.env;

const parsedEnv = envSchema.safeParse(envInput);

if (!parsedEnv.success) {
  console.error("[error] Environment validation failed");
  console.error(
    "[error] Invalid environment variables:",
    z.treeifyError(parsedEnv.error).errors
  );
  console.error(parsedEnv.error);
  process.exit(1);
}

export const env: Env = parsedEnv.data;
