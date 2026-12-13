import type { RouteConfig } from "@hono/zod-openapi";
import { isAuthorizationGuard } from "@repo/authorization/hono";
import { describe, expect, it } from "vitest";

import { isPublicAccessGuard } from "@/middlewares/guard";
import auditLogsRoutes from "@/modules/audit-logs/routes";
import notificationsHandler from "@/modules/notifications/handler";
import notificationsRoutes from "@/modules/notifications/routes";
import rolesRoutes from "@/modules/roles/routes";
import statusRoutes from "@/modules/status/routes";
import usersRoutes from "@/modules/users/routes";
import { app } from "@/server";

const protectedRouteMaps = {
  "audit-logs": auditLogsRoutes,
  notifications: notificationsRoutes,
  roles: rolesRoutes,
  users: usersRoutes,
} satisfies Record<string, Record<string, RouteConfig>>;

const publicRouteMaps = {
  status: statusRoutes,
} satisfies Record<string, Record<string, RouteConfig>>;

const middlewareOf = (route: RouteConfig) => {
  if (!route.middleware) {
    return [];
  }

  return Array.isArray(route.middleware)
    ? route.middleware
    : [route.middleware];
};

const flattenRoutes = (
  routeMaps: Record<string, Record<string, RouteConfig>>
) =>
  Object.entries(routeMaps).flatMap(([routeModule, routeMap]) =>
    Object.entries(routeMap).map(([operation, route]) => ({
      middleware: middlewareOf(route),
      operation,
      routeModule,
    }))
  );

describe("authorization route coverage", () => {
  it("protects every non-public route with an authorization guard", () => {
    const unprotected = flattenRoutes(protectedRouteMaps)
      .filter(({ middleware }) => !middleware.some(isAuthorizationGuard))
      .map(({ operation, routeModule }) => `${routeModule}.${operation}`);

    expect(unprotected).toStrictEqual([]);
  });

  it("marks every public route explicitly with isPublicAccess", () => {
    const unguarded = flattenRoutes(publicRouteMaps)
      .filter(({ middleware }) => !middleware.some(isPublicAccessGuard))
      .map(({ operation, routeModule }) => `${routeModule}.${operation}`);

    expect(unguarded).toStrictEqual([]);
  });

  it("ensures every non-auth API route mounted on app has an explicit guard", () => {
    const routesByEndpoint = new Map<string, unknown[]>();

    for (const route of app.routes) {
      if (
        !route.path.startsWith("/api/") ||
        route.path.startsWith("/api/auth") ||
        route.method === "ALL"
      ) {
        continue;
      }

      const key = `${route.method} ${route.path}`;
      const handlers = routesByEndpoint.get(key) ?? [];
      handlers.push(route.handler);
      routesByEndpoint.set(key, handlers);
    }

    const unguarded = [...routesByEndpoint.entries()]
      .filter(
        ([, handlers]) =>
          !handlers.some(
            (handler) =>
              isAuthorizationGuard(handler) || isPublicAccessGuard(handler)
          )
      )
      .map(([endpoint]) => endpoint);

    expect(routesByEndpoint.size).toBeGreaterThan(0);
    expect(unguarded).toStrictEqual([]);
  });

  it("registers GET /push-tokens before GET /:notificationId so static path is not shadowed", () => {
    const getPaths = notificationsHandler.routes
      .filter((route) => route.method === "GET")
      .map((route) => route.path);

    const pushTokensIndex = getPaths.indexOf("/push-tokens");
    const notificationByIdIndex = getPaths.indexOf("/:notificationId");

    expect(pushTokensIndex).toBeGreaterThanOrEqual(0);
    expect(notificationByIdIndex).toBeGreaterThan(pushTokensIndex);
  });
});
