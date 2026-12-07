import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

import { env } from "@/env";
import type { Env } from "@/lib/context";
import { resolveClientIpFromParts } from "@/lib/ip";
import { logger } from "@/lib/logger";
import { recordHttpRequestDuration } from "@/lib/metrics";
import { getTraceIdFromContext } from "@/lib/otel-utils";

const BASE_PATH = env.BASE_PATH || "";

const HEALTH_CHECK_PATHS = new Set([
  `${BASE_PATH}/api/status`,
  `${BASE_PATH}/api/status/ready`,
]);

export const isHealthCheckPath = (path: string): boolean =>
  HEALTH_CHECK_PATHS.has(path);

export interface ClientAddressInfo {
  forwardedFor: string | undefined;
  remoteAddress: string | undefined;
}

export const getClientAddressInfo = (c: Context<Env>): ClientAddressInfo => {
  let remoteAddress: string | undefined;

  try {
    remoteAddress = getConnInfo(c).remote.address ?? undefined;
  } catch {
    remoteAddress = undefined;
  }

  return { forwardedFor: c.req.header("x-forwarded-for"), remoteAddress };
};

export const resolveClientIp = (c: Context<Env>): string | null => {
  const { forwardedFor, remoteAddress } = getClientAddressInfo(c);

  return resolveClientIpFromParts({
    forwardedFor: forwardedFor ?? null,
    remoteAddress: remoteAddress ?? null,
    trustProxy: env.TRUST_PROXY,
  });
};

const httpLogger = logger.child({ label: "Http-Request" });

const recordCompletedRequest = (c: Context<Env>, startedAt: number): void => {
  const { status } = c.res;
  const durationMs = performance.now() - startedAt;

  recordHttpRequestDuration({
    durationMs,
    method: c.req.method,
    route: c.req.routePath,
    statusCode: status,
  });

  if (isHealthCheckPath(c.req.path)) {
    return;
  }

  let level = "info";

  if (status >= 500) {
    level = "error";
  } else if (status >= 400) {
    level = "warn";
  }

  httpLogger.log(level, "request completed", {
    client_ip: resolveClientIp(c),
    duration_ms: Number(durationMs.toFixed(1)),
    method: c.req.method,
    path: c.req.path,
    request_id: c.get("requestId") ?? null,
    route: c.req.routePath,
    status,
    trace_id: getTraceIdFromContext(c),
  });
};

export const requestLogMiddleware = createMiddleware<Env>((c, next) => {
  const startedAt = performance.now();

  return next().then(() => recordCompletedRequest(c, startedAt));
});
