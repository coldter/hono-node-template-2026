import type { RouteConfig } from "@hono/zod-openapi";
import { isAuthorizationGuard } from "@repo/authorization/hono";
import { describe, expect, it } from "vitest";

import { isPublicAccessGuard } from "@/middlewares/guard/is-public-access";
import auditLogsRoutes from "@/modules/audit-logs/routes";
import rolesRoutes from "@/modules/auth/roles/routes";
import notificationsRoutes from "@/modules/notifications/routes";
import statusRoutes from "@/modules/status/routes";
import usersRoutes from "@/modules/users/routes";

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
});
