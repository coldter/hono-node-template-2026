/* oxlint-disable vitest/prefer-to-be-truthy, vitest/prefer-to-be-falsy -- strict boolean assertions are intentional */
import { Hono } from "hono";
import type { ErrorHandler } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";

import { principalNotActive } from "../conditions";
import {
  AUTHORIZATION_GUARD,
  createAuthorize,
  getAuthorizedResource,
  isAuthorizationGuard,
} from "../hono";
import { createAuthSchema } from "../schema";
import type { Principal } from "../types";

const NO_RESOURCE_LOADED_PATTERN = /no resource was loaded/u;

const auth = createAuthSchema({
  globalPolicies: (p) => [
    p.deny("*").to("*").whereCondition(principalNotActive()),
  ],
  roles: ["admin", "user"],
  systemAdminRoles: ["admin"],
});

interface TestResource {
  createdBy: string;
  id: string;
}

const testResource = auth.createResource<TestResource>()("test", {
  actions: ["list", "view", "create", "update", "delete", "explode"],
  policies: (p) => [
    p.allow("admin").to("*"),
    p.allow("user").to("list"),
    p.allow("user").to("view", "update").whereOwner(),
    p
      .allow("user")
      .to("explode")
      .where(
        () => {
          throw new Error("condition boom");
        },
        { effect: "principal_only" }
      ),
  ],
  resolveOwner: (r) => r.createdBy,
});

const registry = auth.buildRegistry({ test: testResource });

const adminPrincipal: Principal = {
  attributes: { status: "active" },
  id: "usr_admin",
  roles: ["admin"],
};

const userPrincipal: Principal = {
  attributes: { status: "active" },
  id: "usr_1",
  roles: ["user"],
};

const authorize = createAuthorize(registry, {
  resolvePrincipal: (c) => {
    const principalHeader = c.req.header("x-test-principal");

    if (!principalHeader) {
      return null;
    }

    return JSON.parse(principalHeader);
  },
});

const jsonErrorHandler: ErrorHandler = (err, c) =>
  c.json(
    { error: { code: "INTERNAL_ERROR", message: err.message } },
    { status: 500 }
  );

const principalHeaders = (principal: Principal) => ({
  "x-test-principal": JSON.stringify(principal),
});

describe(createAuthorize, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("allows authorized requests and exposes the loaded resource", async () => {
    const adminApp = new Hono();
    adminApp.use("/test", authorize("test", "list"));
    adminApp.get("/test", (c) => c.json({ ok: true }));

    const adminResponse = await adminApp.request("/test", {
      headers: principalHeaders(adminPrincipal),
    });

    expect(adminResponse.status).toBe(200);

    const ownerApp = new Hono();
    ownerApp.use(
      "/test/:id",
      authorize("test", "view", {
        loadResource: () =>
          Promise.resolve({ createdBy: "usr_1", id: "res_1" }),
      })
    );
    ownerApp.get("/test/:id", (c) =>
      c.json({ id: getAuthorizedResource<TestResource>(c).id })
    );

    const ownerResponse = await ownerApp.request("/test/res_1", {
      headers: principalHeaders(userPrincipal),
    });

    expect(ownerResponse.status).toBe(200);
    await expect(ownerResponse.json()).resolves.toStrictEqual({ id: "res_1" });
  });

  it("maps unauthenticated requests to a 401 body", async () => {
    const unauthorizedApp = new Hono();
    unauthorizedApp.use("/test", authorize("test", "list"));
    unauthorizedApp.get("/test", (c) => c.json({ ok: true }));

    const unauthorized = await unauthorizedApp.request("/test");
    expect(unauthorized.status).toBe(401);
    await expect(unauthorized.json()).resolves.toStrictEqual({
      error: { code: "UNAUTHORIZED", message: "Unauthorized" },
    });
  });

  it("maps forbidden actions to a 403 body", async () => {
    const forbiddenApp = new Hono();
    forbiddenApp.use("/test", authorize("test", "create"));
    forbiddenApp.get("/test", (c) => c.json({ ok: true }));

    const forbidden = await forbiddenApp.request("/test", {
      headers: principalHeaders(userPrincipal),
    });

    expect(forbidden.status).toBe(403);
    await expect(forbidden.json()).resolves.toStrictEqual({
      error: { code: "FORBIDDEN", message: "Forbidden" },
    });
  });

  it("maps missing resources to a 403 body", async () => {
    const missingResourceApp = new Hono();
    missingResourceApp.use(
      "/test/:id",
      authorize("test", "view", { loadResource: () => Promise.resolve(null) })
    );
    missingResourceApp.get("/test/:id", (c) => c.json({ ok: true }));

    const missingResource = await missingResourceApp.request("/test/res_1", {
      headers: principalHeaders(userPrincipal),
    });

    expect(missingResource.status).toBe(403);
    await expect(missingResource.json()).resolves.toStrictEqual({
      error: { code: "FORBIDDEN", message: "Forbidden" },
    });
  });

  it("maps missing resources to a 404 body", async () => {
    const notFoundApp = new Hono();
    notFoundApp.use(
      "/test/:id",
      authorize("test", "view", { loadResource: () => Promise.resolve(null) })
    );
    notFoundApp.get("/test/:id", (c) => c.json({ ok: true }));

    const notFound = await notFoundApp.request("/test/res_1", {
      headers: principalHeaders(adminPrincipal),
    });

    expect(notFound.status).toBe(404);
    await expect(notFound.json()).resolves.toStrictEqual({
      error: { code: "NOT_FOUND", message: "Not Found" },
    });
  });

  it("maps evaluation errors to a 500 body with a logged cause", async () => {
    const spy = vi.spyOn(console, "error").mockReturnValue(undefined);

    const errorApp = new Hono();
    errorApp.use("/test", authorize("test", "explode"));
    errorApp.get("/test", (c) => c.json({ ok: true }));

    const evaluationError = await errorApp.request("/test", {
      headers: principalHeaders(userPrincipal),
    });

    expect(evaluationError.status).toBe(500);
    await expect(evaluationError.json()).resolves.toStrictEqual({
      error: { code: "INTERNAL_ERROR", message: "Internal Server Error" },
    });

    const payloads = spy.mock.calls.map((call) => JSON.parse(String(call[0])));

    const evaluationLog = payloads.find(
      (payload) => payload.event === "authorization.evaluation_error"
    );

    expect(evaluationLog?.path).toBe("/test");
    expect(evaluationLog?.cause?.message).toBe("condition boom");
  });

  it("propagates loader failures and rejects unloaded resources", async () => {
    const loaderErrorApp = new Hono();
    loaderErrorApp.onError(jsonErrorHandler);
    loaderErrorApp.use(
      "/test/:id",
      authorize("test", "view", {
        loadResource: () => Promise.reject(new Error("db error")),
      })
    );
    loaderErrorApp.get("/test/:id", (c) => c.json({ ok: true }));

    const loaderFailure = await loaderErrorApp.request("/test/res_1", {
      headers: principalHeaders(userPrincipal),
    });

    expect(loaderFailure.status).toBe(500);
    await expect(loaderFailure.json()).resolves.toStrictEqual({
      error: { code: "INTERNAL_ERROR", message: "db error" },
    });

    const noResourceApp = new Hono();
    noResourceApp.onError(jsonErrorHandler);
    noResourceApp.use("/test", authorize("test", "list"));
    noResourceApp.get("/test", (c) =>
      c.json({ id: getAuthorizedResource<TestResource>(c).id })
    );

    const noResource = await noResourceApp.request("/test", {
      headers: principalHeaders(adminPrincipal),
    });

    expect(noResource.status).toBe(500);
    await expect(noResource.json()).resolves.toMatchObject({
      error: { message: expect.stringMatching(NO_RESOURCE_LOADED_PATTERN) },
    });
  });
});

describe(isAuthorizationGuard, () => {
  it("detects guards by symbol and rejects plain middleware", () => {
    const guardAuthorize = createAuthorize(registry, {
      resolvePrincipal: () => null,
    });

    expect(isAuthorizationGuard(guardAuthorize("test", "list"))).toBe(true);
    expect(
      isAuthorizationGuard(
        guardAuthorize("test", "view", {
          loadResource: () => Promise.resolve({ createdBy: "u1", id: "u1" }),
        })
      )
    ).toBe(true);

    const marked = Object.assign(async () => {}, {
      [AUTHORIZATION_GUARD]: true,
    });

    expect(isAuthorizationGuard(marked)).toBe(true);

    expect(isAuthorizationGuard(async () => {})).toBe(false);
    expect(isAuthorizationGuard(() => {})).toBe(false);
  });
});
