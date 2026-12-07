import type { RouteConfig } from "@hono/zod-openapi";
import { authorization, buildActor } from "@repo/shared/authorization";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";

import type { Env } from "@/lib/context";
import usersRoutes from "@/modules/users/routes";

const admin = buildActor({
  id: "usr_admin",
  roleSlugs: ["admin"],
  status: "active",
});

const plainUser = buildActor({
  id: "usr_user",
  roleSlugs: ["user"],
  status: "active",
});

const sessionUser: Env["Variables"]["user"] = {
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  deactivatedAt: null,
  deactivatedBy: null,
  deactivatedReason: null,
  email: "self@example.com",
  emailVerified: true,
  failedLoginAttempts: 0,
  id: "usr_self",
  image: null,
  lockedUntil: null,
  name: "Self",
  onboardingCompletedAt: null,
  roleSlugs: ["user"],
  status: "active",
  twoFactorEnabled: false,
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const routeMiddleware = (route: RouteConfig): MiddlewareHandler[] => {
  if (!route.middleware) {
    return [];
  }

  return Array.isArray(route.middleware)
    ? route.middleware
    : [route.middleware];
};

const createRouteApp = (
  user: Env["Variables"]["user"] | null,
  path: string,
  route: RouteConfig
): Hono<Env> => {
  const app = new Hono<Env>();

  if (user) {
    app.use((c, next) => {
      c.set("user", user);

      return next();
    });
  }

  for (const middleware of routeMiddleware(route)) {
    app.use(path, middleware);
  }

  app.all(path, (c) => c.json({ ok: true }));

  return app;
};

describe("user authorization", () => {
  it("grants admins collection and cross-user actions", () => {
    expect(authorization.canPermission(admin, "audit-log:list")).toBeTruthy();
    expect(
      authorization.canPermission(admin, "notification:read")
    ).toBeTruthy();
    expect(authorization.canPermission(admin, "role:list")).toBeTruthy();
    expect(authorization.can(admin, "user", "list")).toBeTruthy();
    expect(
      authorization.can(admin, "user", "view", { id: "usr_user" })
    ).toBeTruthy();
  });

  it("scopes plain users to their own record and non-admin permissions", () => {
    expect(
      authorization.canPermission(plainUser, "audit-log:list")
    ).toBeFalsy();
    expect(
      authorization.canPermission(plainUser, "notification:manage")
    ).toBeTruthy();
    expect(authorization.canPermission(plainUser, "role:list")).toBeTruthy();
    expect(
      authorization.can(plainUser, "user", "view", { id: "usr_user" })
    ).toBeTruthy();
    expect(
      authorization.can(plainUser, "user", "update", { id: "usr_user" })
    ).toBeTruthy();
  });

  it("denies plain users admin actions and foreign user records", () => {
    expect(authorization.evaluate(plainUser, "user", "list")).toStrictEqual({
      allowed: false,
      reason: "DENIED",
    });
    expect(authorization.evaluate(plainUser, "user", "create")).toStrictEqual({
      allowed: false,
      reason: "DENIED",
    });
    expect(
      authorization.evaluate(plainUser, "user", "view", { id: "usr_other" })
    ).toStrictEqual({ allowed: false, reason: "DENIED" });
    expect(
      authorization.evaluate(plainUser, "user", "update", { id: "usr_other" })
    ).toStrictEqual({ allowed: false, reason: "DENIED" });
  });

  it("denies self-targeting on deactivate and assign-roles while allowing other targets", () => {
    expect(
      authorization.evaluate(admin, "user", "deactivate", { id: "usr_admin" })
    ).toStrictEqual({ allowed: false, reason: "EXPLICIT_DENY" });
    expect(
      authorization.evaluate(admin, "user", "assign-roles", { id: "usr_admin" })
    ).toStrictEqual({ allowed: false, reason: "EXPLICIT_DENY" });
    expect(
      authorization.evaluate(admin, "user", "deactivate", { id: "usr_other" })
    ).toStrictEqual({ allowed: true });
    expect(
      authorization.evaluate(admin, "user", "assign-roles", { id: "usr_other" })
    ).toStrictEqual({ allowed: true });
  });

  it("fails closed for inactive, corrupt, and roleless actors", () => {
    const inactive = buildActor({
      id: "usr_inactive",
      roleSlugs: ["admin"],
      status: "inactive",
    });

    expect(authorization.evaluate(inactive, "user", "unlock")).toStrictEqual({
      allowed: false,
      reason: "GLOBAL_DENY",
    });

    const corrupt = buildActor({
      id: "usr_corrupt",
      roleSlugs: ["admin"],
      status: "corrupt",
    });

    expect(corrupt.status).toBe("deleted");
    expect(authorization.evaluate(corrupt, "user", "list")).toStrictEqual({
      allowed: false,
      reason: "GLOBAL_DENY",
    });

    const roleless = buildActor({
      id: "usr_roleless",
      roleSlugs: ["unknown-role"],
      status: "active",
    });

    expect(
      authorization.can(roleless, "user", "view", { id: "usr_roleless" })
    ).toBeFalsy();
  });

  it("guards getMyAccount and deactivateUser routes end-to-end", async () => {
    const unauthenticated = await createRouteApp(
      null,
      "/me",
      usersRoutes.getMyAccount
    ).request("/me");

    expect(unauthenticated.status).toBe(401);

    const authorizedMe = await createRouteApp(
      sessionUser,
      "/me",
      usersRoutes.getMyAccount
    ).request("/me");

    expect(authorizedMe.status).toBe(200);

    const adminUser: Env["Variables"]["user"] = {
      ...sessionUser,
      id: "usr_admin",
      roleSlugs: ["admin"],
    };

    const selfDeactivate = await createRouteApp(
      adminUser,
      "/:userId/deactivate",
      usersRoutes.deactivateUser
    ).request("/usr_admin/deactivate", { method: "POST" });

    expect(selfDeactivate.status).toBe(403);

    const otherDeactivate = await createRouteApp(
      adminUser,
      "/:userId/deactivate",
      usersRoutes.deactivateUser
    ).request("/usr_other/deactivate", { method: "POST" });

    expect(otherDeactivate.status).toBe(200);
  });
});
