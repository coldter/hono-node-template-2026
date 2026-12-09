import { tracingChannel } from "node:diagnostics_channel";
import { styleText } from "node:util";

import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import type { Span } from "@opentelemetry/api";
import type { QueryTrace } from "reylo";
import { z } from "zod";

import { env } from "@/env";
import { logger } from "@/lib/logger";
import { OTEL_ENABLED } from "@/lib/otel-config";

const dbLogger = logger.child({ label: "db" });

type ReyloTraceContext = QueryTrace & {
  span?: Span;
  startedAt?: number;
};

let registered = false;

const warningCodeSchema = z.object({ code: z.string() });

const getWarningCode = (warning: Error): string | undefined => {
  const parsed = warningCodeSchema.safeParse(warning);

  return parsed.success ? parsed.data.code : undefined;
};

export const registerReyloObservability = (): void => {
  if (registered) {
    return;
  }

  registered = true;

  process.on("warning", (warning) => {
    if (getWarningCode(warning) === "REYLO_COLUMN_RETYPED") {
      dbLogger.warn(warning.message);
    }
  });

  const queries = tracingChannel<ReyloTraceContext>("reylo:query");
  const tracer = OTEL_ENABLED ? trace.getTracer("db-reylo") : null;

  queries.subscribe({
    asyncEnd(ctx) {
      if (ctx.changed) {
        dbLogger.warn(
          `${ctx.query.source ?? "query"}: ${ctx.changed.join(", ")} changed type since the build`
        );
      }

      if (ctx.startedAt !== undefined && dbLogger.isDebugEnabled()) {
        const durationMs = Math.round(performance.now() - ctx.startedAt);
        const label = ctx.query.source ?? "sql";

        if (env.NODE_ENV === "production") {
          dbLogger.debug(`${styleText("cyanBright", "DB Query:")} ${label}`, {
            durationMs,
            paramsCount: Object.keys(ctx.params).length,
          });
        } else {
          dbLogger.debug(
            `${styleText("cyanBright", "DB Query:")} ${label} (${durationMs}ms) ${ctx.query.sql}`
          );
        }
      }

      ctx.span?.end();
    },
    end(ctx) {
      if (ctx.sync) {
        ctx.span?.end();
      }
    },
    error(ctx) {
      if (!ctx.span) {
        return;
      }

      const err =
        ctx.error instanceof Error ? ctx.error : new Error(String(ctx.error));

      ctx.span.recordException(err);
      ctx.span.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
    },
    start(ctx) {
      if (dbLogger.isDebugEnabled()) {
        ctx.startedAt = performance.now();
      }

      if (tracer) {
        const summary = ctx.query.source ?? "db.query";
        ctx.span = tracer.startSpan(`db.query ${summary}`, {
          attributes: {
            "db.query.summary": summary,
            "db.query.text": ctx.query.sql,
            "db.system.name": "postgresql",
          },
          kind: SpanKind.CLIENT,
        });
      }
    },
  });
};
