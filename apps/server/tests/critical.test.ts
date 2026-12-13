import { readFileSync } from "node:fs";
import path from "node:path";

import { camelToSnake } from "@repo/db/auth-adapter";
import { getAuthTables } from "better-auth/db";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";

import type { Env } from "@/lib/context";
import {
  authorize,
  isAuthorizationGuard,
  isPublicAccessGuard,
} from "@/middlewares/guard";
import { auth } from "@/modules/auth/instance";
import notificationsHandler from "@/modules/notifications/handler";
import { app } from "@/server";

const CREATE_TABLE_BLOCK =
  /create\s+table\s+(?:["`](?<quoted>[^"`]+)["`]|(?<bare>[a-z_][a-z0-9_]*))\s*\((?<body>[\s\S]*?)\n\);/giu;

const COLUMN_DEFINITION =
  /^\s*(?:["`](?<quoted>[^"`]+)["`]|(?<bare>[a-z_][a-z0-9_]*))\s+/iu;

const CONSTRAINT_KEYWORDS = new Set([
  "check",
  "constraint",
  "exclude",
  "foreign",
  "index",
  "key",
  "primary",
  "unique",
]);

const parseSchemaSqlTables = (sql: string): Map<string, Set<string>> => {
  const tables = new Map<string, Set<string>>();

  for (const match of sql.matchAll(CREATE_TABLE_BLOCK)) {
    const tableName = (
      match.groups?.quoted ??
      match.groups?.bare ??
      ""
    ).toLowerCase();
    const columns = new Set<string>();

    for (const rawLine of (match.groups?.body ?? "").split("\n")) {
      const line = rawLine.trim();

      if (line === "" || line.startsWith("--")) {
        continue;
      }

      const colMatch = COLUMN_DEFINITION.exec(line);
      const colName = (
        colMatch?.groups?.quoted ??
        colMatch?.groups?.bare ??
        ""
      ).toLowerCase();

      if (colName && !CONSTRAINT_KEYWORDS.has(colName)) {
        columns.add(colName);
      }
    }

    tables.set(tableName, columns);
  }

  return tables;
};

const baseUser: NonNullable<Env["Variables"]["user"]> = {
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  email: "user@example.com",
  emailVerified: true,
  id: "usr_self",
  image: null,
  name: "User",
  roleSlugs: ["user"],
  status: "active",
  twoFactorEnabled: false,
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const makeAuthzApp = (user: Env["Variables"]["user"] | null) => {
  const testApp = new Hono<Env>();

  if (user) {
    testApp.use((c, next) => {
      c.set("user", user);

      return next();
    });
  }

  testApp.get("/me", authorize("account:read"), (c) => c.json({ ok: true }));
  testApp.get("/admin", authorize("admin:access"), (c) => c.json({ ok: true }));

  return testApp;
};

describe("critical server invariants", () => {
  it("guards every mounted non-auth API route and keeps static paths before params", () => {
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

    const getPaths = notificationsHandler.routes
      .filter((route) => route.method === "GET")
      .map((route) => route.path);

    expect(routesByEndpoint.size).toBeGreaterThan(0);
    expect(unguarded).toStrictEqual([]);
    expect(getPaths.indexOf("/push-tokens")).toBeLessThan(
      getPaths.indexOf("/:notificationId")
    );
  });

  it("enforces fail-closed authz middleware (401/403/200)", async () => {
    const unauth = await makeAuthzApp(null).request("/me");
    const inactive = await makeAuthzApp({
      ...baseUser,
      status: "inactive",
    }).request("/me");
    const forbidden = await makeAuthzApp(baseUser).request("/admin");
    const allowed = await makeAuthzApp({
      ...baseUser,
      roleSlugs: ["admin"],
    }).request("/admin");

    expect([
      unauth.status,
      inactive.status,
      forbidden.status,
      allowed.status,
    ]).toStrictEqual([401, 403, 403, 200]);
  });

  it("matches every Better Auth table and column against reylo/schema.sql", () => {
    const schemaPath = path.resolve(
      import.meta.dirname,
      "../../../packages/db/reylo/schema.sql"
    );
    const actualTables = parseSchemaSqlTables(
      readFileSync(schemaPath, "utf-8")
    );
    const missing: string[] = [];

    for (const table of Object.values(getAuthTables(auth.options))) {
      const sqlTableName = camelToSnake(`${table.modelName}s`);
      const columns = actualTables.get(sqlTableName);

      if (!columns) {
        missing.push(`table ${sqlTableName}`);
        continue;
      }

      const expectedColumns = new Set([
        "id",
        ...Object.entries(table.fields).map(([key, field]) =>
          camelToSnake(field.fieldName || key)
        ),
      ]);

      for (const column of expectedColumns) {
        if (!columns.has(column)) {
          missing.push(`column ${sqlTableName}.${column}`);
        }
      }
    }

    expect(missing).toStrictEqual([]);
  });
});
