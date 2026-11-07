import { z } from "zod";

import { env } from "@/env";

import packageJson from "../../package.json";

export const SERVICE_NAME = "server" as const;

export const SERVICE_VERSION: string = packageJson.version;

export const { OTEL_ENABLED } = env;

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
