import { env } from "@/env";

import packageJson from "../../package.json";

export const SERVICE_NAME = "server" as const;

export const SERVICE_VERSION: string = packageJson.version;

export const { OTEL_ENABLED } = env;

const SENSITIVE_BODY_FIELD_SET = new Set<string>([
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
]);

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

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;

const redactValue = (value: unknown, seen: WeakSet<object>): unknown => {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) {
      return REDACTED;
    }

    seen.add(value);

    return value.map((item) => redactValue(item, seen));
  }

  if (isPlainRecord(value)) {
    if (seen.has(value)) {
      return REDACTED;
    }

    seen.add(value);

    return redactRecord(value, seen);
  }

  return REDACTED;
};

const redactRecord = (
  record: Record<string, unknown>,
  seen: WeakSet<object>
): Record<string, unknown> => {
  const redacted: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(record)) {
    redacted[key] = SENSITIVE_BODY_FIELD_SET.has(key)
      ? REDACTED
      : redactValue(value, seen);
  }

  return redacted;
};

export const redactSensitiveFields = <T extends object>(
  record: T
): Record<string, unknown> =>
  // SAFETY: object entries are read generically for log/telemetry redaction.
  redactRecord(record as Record<string, unknown>, new WeakSet<object>());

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
