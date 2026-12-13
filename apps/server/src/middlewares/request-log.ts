import type { Context } from "hono";
import { defineMiddleware } from "hono/handler";
import { routePath } from "hono/route";

import { env } from "@/env";
import type { Env } from "@/lib/context";
import { resolveClientIp } from "@/lib/ip";
import { logger } from "@/lib/logger";

const BASE_PATH = env.BASE_PATH || "";

const HEALTH_CHECK_PATHS = new Set([
  `${BASE_PATH}/api/status`,
  `${BASE_PATH}/api/status/ready`,
]);

export const isHealthCheckPath = (path: string): boolean =>
  HEALTH_CHECK_PATHS.has(path);

const httpLogger = logger.child({ label: "Http-Request" });

const recordCompletedRequest = (c: Context<Env>, startedAt: number): void => {
  if (isHealthCheckPath(c.req.path)) {
    return;
  }

  const { status } = c.res;
  const durationMs = performance.now() - startedAt;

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
    route: routePath(c, -1),
    status,
  });
};

export const requestLogMiddleware = defineMiddleware<Env>((c, next) => {
  const startedAt = performance.now();

  return next().then(() => recordCompletedRequest(c, startedAt));
});
