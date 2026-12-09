import "dotenv/config";
import { BRAND_DEFAULTS } from "@repo/shared/brand";
import { z } from "zod";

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

const EMAIL_FROM_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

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
    AUTH_SINGLE_SESSION: booleanEnv("false"),
    BASE_PATH: z.string().default(""),
    BETTER_AUTH_SECRET: z.string(),
    BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
    BRAND_PRIMARY_COLOR: z.string().default(BRAND_DEFAULTS.primaryColor),
    COMPANY_NAME: z.string().default(BRAND_DEFAULTS.companyName),
    CORS_ORIGIN: z
      .string()
      .transform((val) => val.split(",").map((s) => s.trim())),
    DATABASE_TEST_URL: z.string().optional(),
    DATABASE_URL: z.string().min(1).max(1000),
    DB_POOL_MAX: z.coerce.number().default(10),
    EMAIL_FROM: z
      .string()
      .default("noreply@example.com")
      .refine(
        (val) => EMAIL_FROM_PATTERN.test(val) || val.endsWith("@localhost"),
        {
          message: "Invalid email address",
        }
      ),
    EMAIL_FROM_NAME: z.string().default(BRAND_DEFAULTS.appName),

    EMAIL_PROVIDER: z.enum(["nodemailer", "console"]).default("console"),
    ENABLE_DOCS: z
      .string()
      .default("true")
      .transform((val) => val === "true"),
    ENABLE_DOCS_IN_PRODUCTION: booleanEnv("false"),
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
    PORT: z.coerce.number().default(3000),
    REDIS_URL: z.string().optional(),
    SERVER_URL: z.string().default("http://localhost:3000"),
    SKIP_DB: z
      .string()
      .transform((val) => val === "true" || val === "1")
      .optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_PORT: z.coerce.number().optional(),
    SMTP_SECURE: booleanEnv("false"),
    SMTP_USER: z.string().optional(),
    SUPPORT_EMAIL: z.email().default(BRAND_DEFAULTS.supportEmail),
    TRUST_PROXY: booleanEnv("true"),
  })
  .refine((data) => !data.JOBS_ENABLED || Boolean(data.REDIS_URL), {
    message: "REDIS_URL is required when JOBS_ENABLED=true",
    path: ["REDIS_URL"],
  })
  .refine(
    (data) =>
      data.FCM_PROVIDER !== "firebase" ||
      data.FIREBASE_SERVICE_ACCOUNT_KEY_BASE64,
    {
      message:
        "FIREBASE_SERVICE_ACCOUNT_KEY_BASE64 is required when FCM_PROVIDER=firebase",
      path: ["FIREBASE_SERVICE_ACCOUNT_KEY_BASE64"],
    }
  );

type Env = z.infer<typeof envSchema>;

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  if (
    process.env.SKIP_ENV_VALIDATION === "true" ||
    process.env.SKIP_ENV_VALIDATION === "1" ||
    process.env.NODE_ENV === "test"
  ) {
    console.warn("[warn] Skipping environment validation");
  } else {
    console.error("[error] Environment validation failed");
    console.error(
      "[error] Invalid environment variables:",
      z.treeifyError(parsedEnv.error).errors
    );
    console.error(parsedEnv.error);
    process.exit(1);
  }
}

// SAFETY: environment values are copied from the live process.env when validation is skipped; the copy is a deliberate value snapshot typed as Env.
export const env: Env = parsedEnv.success
  ? parsedEnv.data
  : { ...({} as Env), ...process.env };
