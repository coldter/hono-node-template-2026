import path from "node:path";

import { BRAND_DEFAULTS } from "@repo/shared/brand";
import { z } from "zod";

// Load the single workspace root .env outside tests without overriding process env vars.
if (process.env.NODE_ENV !== "test") {
  try {
    process.loadEnvFile(path.resolve(import.meta.dirname, "../../../.env"));
  } catch (error) {
    const isMissing =
      error instanceof Error && "code" in error && error.code === "ENOENT";

    if (!isMissing) {
      throw error;
    }
  }
}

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
    LOG_LEVEL: z
      .enum(["error", "warn", "info", "http", "verbose", "debug", "silly"])
      .default("info"),
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    REDIS_URL: z.string().min(1),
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
      REDIS_URL: "redis://127.0.0.1:6379",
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
