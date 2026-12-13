import { httpInstrumentationMiddleware } from "@hono/otel";
import { OpenAPIHono } from "@hono/zod-openapi";
import { cors } from "hono/cors";
import { methodNotAllowed } from "hono/method-not-allowed";
import { requestId } from "hono/request-id";
import { trimTrailingSlash } from "hono/trailing-slash";

import { env } from "@/env";
import type { Env } from "@/lib/context";
import { handleError } from "@/lib/errors";
import {
  OTEL_ENABLED,
  sanitizeUrl,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "@/lib/otel-config";
import { authContextMiddleware } from "@/middlewares/auth-context";
import { globalRateLimitMW } from "@/middlewares/rate-limit";
import { requestLogMiddleware } from "@/middlewares/request-log";
import auditLogsHandler from "@/modules/audit-logs/handler";
import authRouteHandler from "@/modules/auth/handler";
import notificationsHandler from "@/modules/notifications/handler";
import rolesHandler from "@/modules/roles/handler";
import statusHandler from "@/modules/status/handler";
import usersHandler from "@/modules/users/handler";

const baseApp = new OpenAPIHono<Env>().basePath(env.BASE_PATH || "");

baseApp.use(requestId());

if (OTEL_ENABLED) {
  baseApp.use(
    httpInstrumentationMiddleware({
      captureRequestHeaders: [
        "content-type",
        "accept",
        "user-agent",
        "traceparent",
      ],
      captureResponseHeaders: ["content-type", "content-length"],
      getUrlFull: (c) => sanitizeUrl(c.req.url),
      serviceName: SERVICE_NAME,
      serviceVersion: SERVICE_VERSION,
    })
  );
}

baseApp.use(trimTrailingSlash());

baseApp.use(requestLogMiddleware);

if (env.CORS_ORIGIN.length === 0) {
  throw new Error(
    "CORS_ORIGIN is required and must contain at least one origin"
  );
}

baseApp.use(
  "/*",
  cors({
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "OPTIONS", "PATCH", "DELETE", "PUT"],
    credentials: true,
    origin: env.CORS_ORIGIN,
  })
);

baseApp.use(globalRateLimitMW);

baseApp.use(authContextMiddleware);

baseApp.use(
  methodNotAllowed({
    app: baseApp,
    onMethodNotAllowed: (c, methods) =>
      c.json(
        {
          error: {
            code: "METHOD_NOT_ALLOWED",
            message: "Method Not Allowed",
          },
        },
        405,
        {
          Allow: methods.join(", "),
        }
      ),
  })
);

baseApp.notFound((c) =>
  c.json(
    {
      error: {
        code: "NOT_FOUND",
        message: "Not Found",
      },
    },
    404
  )
);

baseApp.onError(handleError);

export const app = baseApp
  .route("/api/auth", authRouteHandler)
  .route("/api/audit-logs", auditLogsHandler)
  .route("/api/notifications", notificationsHandler)
  .route("/api/roles", rolesHandler)
  .route("/api/status", statusHandler)
  .route("/api/users", usersHandler);
