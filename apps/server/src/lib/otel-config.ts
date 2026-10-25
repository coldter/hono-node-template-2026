import { z } from "zod";

import { env } from "@/env";

import packageJson from "../../package.json";

export const SERVICE_NAME = "server" as const;

export const SERVICE_VERSION: string = packageJson.version;

export const { OTEL_ENABLED } = env;

const SENSITIVE_HEADER_PATTERNS = [
  /^authorization$/iu,
  /^cookie$/iu,
  /^set-cookie$/iu,
  /^x-api-key$/iu,
  /^x-auth-token$/iu,
  /^x-csrf-token$/iu,
  /^x-xsrf-token$/iu,
  /^session$/iu,
  /^session-id$/iu,
  /^xsrf-token$/iu,
  /^x-.*/iu,
  /^api-.*key$/iu,
  /^better-auth.*/iu,
] as const;

const SAFE_HEADER_PATTERNS = [
  /^content-type$/iu,
  /^content-length$/iu,
  /^content-encoding$/iu,
  /^accept$/iu,
  /^accept-encoding$/iu,
  /^accept-language$/iu,
  /^user-agent$/iu,
  /^traceparent$/iu,
  /^tracestate$/iu,
  /^origin$/iu,
  /^access-control-request-method$/iu,
  /^access-control-request-headers$/iu,
] as const;

const SENSITIVE_BODY_FIELDS = [
  "password",
  "currentPassword",
  "newPassword",
  "confirmPassword",
  "token",
  "refreshToken",
  "accessToken",
  "apiKey",
  "secretKey",
  "email",
  "phone",
  "phoneNumber",
  "socialSecurityNumber",
  "ssn",
  "creditCard",
  "cardNumber",
  "cvv",
  "cvc",
  "sessionToken",
  "sessionId",
  "csrfToken",
] as const;

const SENSITIVE_QUERY_PARAMS = [
  "token",
  "api_key",
  "apiKey",
  "session",
  "session_id",
  "sessionId",
  "auth",
  "auth_token",
] as const;

const BLOCK_ALL_COOKIES = true as const;

const REDACTED = "[REDACTED]";

const SENSITIVE_BODY_FIELD_SET = new Set<string>(SENSITIVE_BODY_FIELDS);

export type RedactableValue =
  | boolean
  | null
  | number
  | string
  | undefined
  | RedactableValue[]
  | RedactableRecord;

export interface RedactableRecord {
  [key: string]: RedactableValue;
}

const numberSchema = z.union([
  z.number(),
  z.nan(),
  z.literal(Number.POSITIVE_INFINITY),
  z.literal(Number.NEGATIVE_INFINITY),
]);

const redactableValueSchema: z.ZodType<RedactableValue> = z.lazy(() =>
  z.union([
    z.boolean(),
    z.null(),
    numberSchema,
    z.string(),
    z.undefined(),
    z.array(redactableValueSchema),
    z.record(z.string(), redactableValueSchema),
  ])
);

const redactableRecordSchema: z.ZodType<RedactableRecord> = z.record(
  z.string(),
  redactableValueSchema
);

const scalarRedactableSchema = z.union([
  z.boolean(),
  z.null(),
  numberSchema,
  z.string(),
  z.undefined(),
]);

export const isHeaderSafe = (headerName: string): boolean => {
  for (const pattern of SENSITIVE_HEADER_PATTERNS) {
    if (pattern.test(headerName)) {
      return false;
    }
  }

  for (const pattern of SAFE_HEADER_PATTERNS) {
    if (pattern.test(headerName)) {
      return true;
    }
  }

  return false;
};

const redactEntries = <T extends object>(
  record: T,
  redact: (value: RedactableValue) => RedactableValue
): RedactableRecord => {
  const redacted: RedactableRecord = {};

  for (const [key, value] of Object.entries(record)) {
    redacted[key] = SENSITIVE_BODY_FIELD_SET.has(key)
      ? REDACTED
      : redact(value);
  }

  return redacted;
};

const redactValue = (value: RedactableValue): RedactableValue => {
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item));
  }

  const nested = redactableRecordSchema.safeParse(value);

  if (!nested.success) {
    const scalar = scalarRedactableSchema.safeParse(value);

    return scalar.success ? scalar.data : REDACTED;
  }

  return redactEntries(nested.data, redactValue);
};

export const redactSensitiveFields = <T extends object>(
  record: T
): RedactableRecord => redactEntries(record, redactValue);

export const sanitizeUrl = (url: string): string => {
  try {
    const urlObj = new URL(url);
    const params = urlObj.searchParams;

    for (const param of SENSITIVE_QUERY_PARAMS) {
      params.delete(param);
    }

    if (params.toString() === "") {
      urlObj.search = "";
    }

    return urlObj.toString();
  } catch {
    const parts = url.split("?");

    return parts.at(0) ?? "";
  }
};

export const shouldCaptureCookies = (): boolean => !BLOCK_ALL_COOKIES;

export const REDACTION_CONFIG = {
  blockAllCookies: BLOCK_ALL_COOKIES,
  isHeaderSafe,
  redactSensitiveFields,
  safeHeaderPatterns: SAFE_HEADER_PATTERNS,
  sanitizeUrl,
  sensitiveBodyFields: SENSITIVE_BODY_FIELDS,
  sensitiveHeaderPatterns: SENSITIVE_HEADER_PATTERNS,
  sensitiveQueryParams: SENSITIVE_QUERY_PARAMS,
  shouldCaptureCookies,
} as const;
