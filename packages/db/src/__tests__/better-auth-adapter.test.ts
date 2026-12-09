import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { betterAuth } from "better-auth";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { createMysqlBetterAuthAdapter } from "../better-auth-adapter";
import { createMysqlPool, withTransaction } from "../client";
import type { DbPool } from "../client";
import { generateIdForModel, generatePrefixedCuid, ID_PREFIXES } from "../ids";
import {
  countAuditLogs,
  createAuditLog,
  listAuditLogs,
} from "../queries/audit-logs";
import {
  listPreferencesByUser,
  upsertPreferences,
} from "../queries/notifications";
import { healthCheck } from "../queries/status";
import {
  countUsers,
  createUser,
  getUserById,
  listUsers,
} from "../queries/users";

const readEnvLocalDatabaseUrl = (): string | undefined => {
  const envLocalPath = path.resolve(import.meta.dirname, "../../.env.local");

  if (!existsSync(envLocalPath)) {
    return undefined;
  }

  for (const line of readFileSync(envLocalPath, "utf-8").split("\n")) {
    const trimmed = line.trim();

    if (trimmed.startsWith("DATABASE_URL=")) {
      return trimmed.slice("DATABASE_URL=".length).replaceAll(/^"|"$/gu, "");
    }
  }

  return undefined;
};

const databaseUrl =
  process.env.DATABASE_TEST_URL ||
  process.env.DATABASE_URL ||
  readEnvLocalDatabaseUrl();

const describeWithDb = databaseUrl ? describe : describe.skip;

describeWithDb("mysql2 client, reylo queries, and better auth adapter", () => {
  let pool: DbPool;

  beforeAll(() => {
    pool = createMysqlPool({ uri: databaseUrl });
  });

  afterAll(async () => {
    await pool.end();
  });

  test("runs healthCheck and filters users inside a rolled-back transaction", async () => {
    await expect(healthCheck.run(pool)).resolves.toStrictEqual({ ok: 1 });

    const rollbackSentinel = new Error("intentional test rollback");
    const uniqueEmail = `reylo-users-${Date.now()}@example.com`;
    const userId = generatePrefixedCuid(ID_PREFIXES.user);

    await expect(
      withTransaction(pool, async (tx) => {
        await createUser.run(tx, {
          email: uniqueEmail,
          email_verified: false,
          id: userId,
          name: "Reylo Test User",
          role_slugs: ["user", "admin"],
        });

        const user = await getUserById.run(tx, { id: userId });

        expect(user).toMatchObject({
          id: userId,
          roleSlugs: ["user", "admin"],
          status: "active",
        });

        const [listed, counted] = await Promise.all([
          listUsers.run(tx, {
            filters: {
              order: "desc",
              role: "admin",
              search: uniqueEmail,
              sort: "createdAt",
              status: "active",
            },
            limit: 10,
            offset: 0,
          }),
          countUsers.run(tx, {
            filters: {
              role: "admin",
              search: uniqueEmail,
              status: "active",
            },
          }),
        ]);

        expect({ count: counted.total, email: listed[0]?.email }).toStrictEqual(
          { count: 1, email: uniqueEmail }
        );

        throw rollbackSentinel;
      })
    ).rejects.toThrow(rollbackSentinel);

    const afterRollback = await countUsers.run(pool, {
      filters: { search: uniqueEmail },
    });

    expect(afterRollback.total).toBe(0);
  });

  test("upserts notification preferences and queries audit logs with wildcard prefix", async () => {
    const rollbackSentinel = new Error("intentional test rollback");
    const uniqueEmail = `reylo-audit-${Date.now()}@example.com`;
    const userId = generatePrefixedCuid(ID_PREFIXES.user);
    const auditLogId = generatePrefixedCuid(ID_PREFIXES.auditLog);

    await expect(
      withTransaction(pool, async (tx) => {
        await createUser.run(tx, {
          email: uniqueEmail,
          email_verified: false,
          id: userId,
          name: "Audit Test User",
          role_slugs: ["user"],
        });

        await upsertPreferences.run(tx, {
          rows: [
            {
              emailEnabled: true,
              id: generatePrefixedCuid(ID_PREFIXES.notificationPreference),
              pushEnabled: false,
              typePattern: "*",
              userId,
            },
          ],
        });

        const prefs = await listPreferencesByUser.run(tx, { user_id: userId });
        expect(prefs[0]?.pushEnabled).toBeFalsy();

        await createAuditLog.run(tx, {
          actor_id: userId,
          actor_type: "user",
          event: "user.created",
          id: auditLogId,
          ip_address: "127.0.0.1",
          metadata: { source: "integration-test" },
          target_id: userId,
          target_type: "user",
          user_agent: "vitest",
        });

        const [logs, logCount] = await Promise.all([
          listAuditLogs.run(tx, {
            filters: {
              actorId: userId,
              eventPrefix: "user.",
              order: "desc",
              sort: "createdAt",
            },
            limit: 10,
            offset: 0,
          }),
          countAuditLogs.run(tx, {
            filters: {
              actorId: userId,
              eventPrefix: "user.",
            },
          }),
        ]);

        expect({
          count: logCount.total,
          id: logs[0]?.id,
          metadata: logs[0]?.metadata,
        }).toStrictEqual({
          count: 1,
          id: auditLogId,
          metadata: { source: "integration-test" },
        });

        throw rollbackSentinel;
      })
    ).rejects.toThrow(rollbackSentinel);
  });

  test("supports Better Auth signUpEmail and json role_slugs on mysql2 Pool", async () => {
    const email = `ba-adapter-${Date.now()}@example.com`;

    const auth = betterAuth({
      advanced: {
        database: {
          generateId: (options) => generateIdForModel(options.model),
        },
      },
      baseURL: "http://localhost:3000",
      database: createMysqlBetterAuthAdapter(pool),
      emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
      },
      secret: "test-secret-for-better-auth-mysql-adapter-1234567890",
      user: {
        additionalFields: {
          roleSlugs: {
            defaultValue: ["user"],
            input: false,
            required: true,
            type: "string[]",
          },
          status: {
            defaultValue: "active",
            input: false,
            required: true,
            type: "string",
          },
        },
      },
    });

    let createdUserId: string | null = null;

    try {
      const signUp = await auth.api.signUpEmail({
        body: {
          email,
          name: "Adapter Test",
          password: "SuperSecretPassword123!",
        },
      });

      createdUserId = signUp.user.id;
      expect(signUp.user.id.startsWith("usr_")).toBeTruthy();
      expect(signUp.user).toMatchObject({
        email,
        roleSlugs: ["user"],
      });
      expect(signUp.token).toBeTruthy();

      const signIn = await auth.api.signInEmail({
        body: {
          email,
          password: "SuperSecretPassword123!",
        },
      });

      expect(signIn.user.id).toBe(createdUserId);
    } finally {
      if (createdUserId) {
        await pool.query("delete from users where id = ?", [createdUserId]);
      }
    }
  });
});
