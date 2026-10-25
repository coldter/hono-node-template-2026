import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { Attributes, Span, SpanOptions } from "@opentelemetry/api";
import type { Context } from "hono";

import type { Env } from "@/lib/context";

import {
  OTEL_ENABLED,
  redactSensitiveFields,
  SERVICE_NAME,
} from "./otel-config";

export const getTracer = () => trace.getTracer(SERVICE_NAME);

export const withSpan = <T>(
  name: string,
  fn: (span: Span) => Promise<T>,
  options?: SpanOptions
): Promise<T> => {
  if (!OTEL_ENABLED) {
    const tracer = trace.getTracer(SERVICE_NAME);

    return fn(tracer.startSpan(name));
  }

  const tracer = getTracer();

  const safeOptions: SpanOptions = { ...options };

  if (options?.attributes) {
    safeOptions.attributes = redactSensitiveFields(options.attributes);
  }

  return tracer.startActiveSpan(name, safeOptions, async (span) => {
    try {
      const result = await fn(span);
      span.end();

      return result;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));

      span.setAttribute("error.type", err.constructor.name);

      span.recordException(err);
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: err.message,
      });

      span.end();
      throw error;
    }
  });
};

export const setSpanAttributes = (attributes: Attributes): void => {
  if (!OTEL_ENABLED) {
    return;
  }

  const span = trace.getActiveSpan();

  if (!span) {
    return;
  }

  const sanitized = redactSensitiveFields(attributes);
  span.setAttributes(sanitized);
};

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

export const recordSpanException = (error: Error): void => {
  if (!OTEL_ENABLED) {
    return;
  }

  const span = trace.getActiveSpan();

  if (!span) {
    return;
  }

  span.setAttribute("error.type", error.constructor.name);
  span.recordException(error);
  span.setStatus({
    code: SpanStatusCode.ERROR,
    message: error.message,
  });
};

export const startSpan = (name: string, options?: SpanOptions): Span => {
  if (!OTEL_ENABLED) {
    const tracer = trace.getTracer(SERVICE_NAME);

    return tracer.startSpan(name);
  }

  const tracer = getTracer();

  const safeOptions: SpanOptions = { ...options };

  if (options?.attributes) {
    safeOptions.attributes = redactSensitiveFields(options.attributes);
  }

  return tracer.startSpan(name, safeOptions);
};

export const getTraceId = (): string | undefined => {
  if (!OTEL_ENABLED) {
    return;
  }

  const span = trace.getActiveSpan();

  if (!span) {
    return;
  }

  return span.spanContext().traceId;
};

export const getSpanId = (): string | undefined => {
  if (!OTEL_ENABLED) {
    return;
  }

  const span = trace.getActiveSpan();

  if (!span) {
    return;
  }

  return span.spanContext().spanId;
};

export const getTraceIdFromContext = (c: Context<Env>): string | null =>
  c.get("otel")?.traceId ?? null;
