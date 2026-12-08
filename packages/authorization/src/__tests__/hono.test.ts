import type { Context } from "hono";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";

import type { AuthorizationErrorEvent } from "../hono";
import {
  createAuthorize,
  getAuthorizedTarget,
  isAuthorizationGuard,
} from "../hono";
import { createAuthorizer } from "../index";

interface TestActor {
  readonly id: string;
  readonly roles: readonly ("admin" | "user")[];
  readonly status: "active" | "inactive";
}

interface UserTarget {
  readonly id: string;
  readonly label?: string;
}

interface TestEnv {
  Variables: {
    actor: TestActor | null;
  };
}

const isAdmin = (actor: TestActor) => actor.roles.includes("admin");

const authz = createAuthorizer({
  isActive: (actor: TestActor) => actor.status === "active",
  policies: {
    "user:deactivate": (actor: TestActor, target: UserTarget) =>
      isAdmin(actor) && target.id !== actor.id,
    "user:explode": (_actor: TestActor, _target: UserTarget) => {
      throw new Error("db rule error");
    },
    "user:list": isAdmin,
  },
});

const admin: TestActor = {
  id: "usr_admin",
  roles: ["admin"],
  status: "active",
};

const plainUser: TestActor = {
  id: "usr_plain",
  roles: ["user"],
  status: "active",
};

const inactiveAdmin: TestActor = {
  id: "usr_inactive",
  roles: ["admin"],
  status: "inactive",
};

describe("Hono authorize middleware", () => {
  it("marks middleware as an authorization guard", () => {
    const authorize = createAuthorize(authz, {
      resolveActor: (c: Context<TestEnv>) => c.get("actor"),
    });

    const guard = authorize("user:list");

    expect(isAuthorizationGuard(guard)).toBeTruthy();
    expect(isAuthorizationGuard(() => {})).toBeFalsy();
    expect(isAuthorizationGuard(null)).toBeFalsy();
  });

  it("returns 401/403/200 for untargeted routes", async () => {
    const authorize = createAuthorize(authz, {
      resolveActor: (c: Context<TestEnv>) => c.get("actor"),
    });

    const createApp = (actor: TestActor | null) => {
      const app = new Hono<TestEnv>();

      app.use((c, next) => {
        c.set("actor", actor);

        return next();
      });
      app.get("/users", authorize("user:list"), (c) => c.json({ ok: true }));

      return app;
    };

    const anonRes = await createApp(null).request("/users");
    const userRes = await createApp(plainUser).request("/users");
    const inactiveRes = await createApp(inactiveAdmin).request("/users");
    const adminRes = await createApp(admin).request("/users");

    expect(anonRes.status).toBe(401);
    expect(userRes.status).toBe(403);
    expect(inactiveRes.status).toBe(403);
    expect(adminRes.status).toBe(200);
  });

  it("short-circuits loader before DB access when unauthenticated, inactive, or precheck fails", async () => {
    const loadSpy = vi.fn<() => Promise<UserTarget | null>>(() =>
      Promise.resolve({ id: "usr_target" })
    );

    const authorize = createAuthorize(authz, {
      resolveActor: (c: Context<TestEnv>) => c.get("actor"),
    });

    const createApp = (actor: TestActor | null) => {
      const app = new Hono<TestEnv>();

      app.use((c, next) => {
        c.set("actor", actor);

        return next();
      });
      app.post(
        "/users/:id/deactivate",
        authorize("user:deactivate", { load: loadSpy, precheck: isAdmin }),
        (c) => c.json({ ok: true })
      );

      return app;
    };

    const anonRes = await createApp(null).request(
      "/users/usr_target/deactivate",
      { method: "POST" }
    );

    const userRes = await createApp(plainUser).request(
      "/users/usr_target/deactivate",
      { method: "POST" }
    );

    const inactiveRes = await createApp(inactiveAdmin).request(
      "/users/usr_target/deactivate",
      { method: "POST" }
    );

    expect(anonRes.status).toBe(401);
    expect(userRes.status).toBe(403);
    expect(inactiveRes.status).toBe(403);
    expect(loadSpy).not.toHaveBeenCalled();
  });

  it("loads target directly via loader function, handles 404/403/200, and exposes getAuthorizedTarget", async () => {
    const records = new Map<string, UserTarget>([
      ["usr_admin", { id: "usr_admin", label: "Admin" }],
      ["usr_plain", { id: "usr_plain", label: "Plain" }],
    ]);

    const authorize = createAuthorize(authz, {
      resolveActor: (c: Context<TestEnv>) => c.get("actor"),
    });

    const createApp = (actor: TestActor | null) => {
      const app = new Hono<TestEnv>();

      app.use((c, next) => {
        c.set("actor", actor);

        return next();
      });
      app.post(
        "/users/:id/deactivate",
        authorize(
          "user:deactivate",
          (c) => records.get(c.req.param("id") ?? "") ?? null
        ),
        (c) => {
          const target = getAuthorizedTarget<UserTarget>(c);

          return c.json({ id: target.id, label: target.label });
        }
      );

      return app;
    };

    const missingRes = await createApp(admin).request(
      "/users/usr_missing/deactivate",
      { method: "POST" }
    );

    const selfRes = await createApp(admin).request(
      "/users/usr_admin/deactivate",
      { method: "POST" }
    );

    const allowedRes = await createApp(admin).request(
      "/users/usr_plain/deactivate",
      { method: "POST" }
    );

    expect(missingRes.status).toBe(404);
    expect(selfRes.status).toBe(403);
    expect(allowedRes.status).toBe(200);
    await expect(allowedRes.json()).resolves.toStrictEqual({
      id: "usr_plain",
      label: "Plain",
    });
  });

  it("invokes onError and returns 500 on evaluation errors", async () => {
    const onError = vi.fn<(event: AuthorizationErrorEvent) => void>();

    const authorize = createAuthorize(authz, {
      onError,
      resolveActor: (c: Context<TestEnv>) => c.get("actor"),
    });

    const app = new Hono<TestEnv>();

    app.use((c, next) => {
      c.set("actor", admin);

      return next();
    });
    app.get(
      "/explode",
      authorize("user:explode", () => ({ id: "1" })),
      (c) => c.json({ ok: true })
    );

    const response = await app.request("/explode");

    expect(response.status).toBe(500);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/explode",
        permission: "user:explode",
      })
    );
  });

  it("throws a clear error if getAuthorizedTarget is called without a loader", async () => {
    const app = new Hono<TestEnv>();

    app.get("/missing-target", (c) => {
      expect(() => getAuthorizedTarget<UserTarget>(c)).toThrow(
        "getAuthorizedTarget() called without a loaded target"
      );

      return c.json({ ok: true });
    });

    const response = await app.request("/missing-target");

    expect(response.status).toBe(200);
  });
});
