import { trace } from "@opentelemetry/api";
import type { Attributes } from "@opentelemetry/api";

import { OTEL_ENABLED, redactSensitiveFields } from "./otel-config";

export const addSpanEvent = (name: string, attributes?: Attributes): void => {
  if (!OTEL_ENABLED) {
    return;
  }

  const span = trace.getActiveSpan();

  if (!span) {
    return;
  }

  // SAFETY: redactSensitiveFields preserves OpenTelemetry primitive/array attribute values.
  const sanitized = attributes
    ? (redactSensitiveFields(attributes) as Attributes)
    : undefined;
  span.addEvent(name, sanitized);
};

export const getActiveTraceId = (): string | null => {
  if (!OTEL_ENABLED) {
    return null;
  }

  return trace.getActiveSpan()?.spanContext().traceId ?? null;
};
