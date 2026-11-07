import { trace } from "@opentelemetry/api";
import type { Attributes } from "@opentelemetry/api";
import type { Context } from "hono";

import type { Env } from "@/lib/context";

import {
  OTEL_ENABLED,
  redactSensitiveFields,
  SERVICE_NAME,
} from "./otel-config";

export const getTracer = () => trace.getTracer(SERVICE_NAME);

export const addSpanEvent = (name: string, attributes?: Attributes): void => {
  if (!OTEL_ENABLED) {
    return;
  }

  const span = trace.getActiveSpan();

  if (!span) {
    return;
  }

  const sanitized = attributes ? redactSensitiveFields(attributes) : undefined;
  span.addEvent(name, sanitized);
};

export const getTraceIdFromContext = (c: Context<Env>): string | null =>
  c.get("otel")?.traceId ?? null;
