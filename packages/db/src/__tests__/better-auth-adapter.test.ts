import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { betterAuth } from "better-auth";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createMysqlBetterAuthAdapter } from "../better-auth-adapter";
import { createMysqlPool } from "../client";
import type { DbPool } from "../client";
import { generateIdForModel } from "../ids";

const readRootEnvDatabaseUrl = (): string | undefined => {
  const envPath = path.resolve(import.meta.dirname, "../../../../.env");

  if (!existsSync(envPath)) {
    return undefined;
  }

  for (const line of readFileSync(envPath, "utf-8").split("\n")) {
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
  readRootEnvDatabaseUrl();

describe.skipIf(!databaseUrl)("Better Auth MySQL adapter", () => {
  let pool: DbPool;

  beforeAll(() => {
    pool = createMysqlPool({ uri: databaseUrl });
  });

  afterAll(async () => {
    await pool.end();
  });

  it("signs up and signs in a user via the custom mysql2 adapter", async () => {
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

      const signIn = await auth.api.signInEmail({
        body: { email, password: "SuperSecretPassword123!" },
      });

      expect(signUp.user).toMatchObject({ email, roleSlugs: ["user"] });
      expect(signIn.user.id).toBe(createdUserId);
    } finally {
      if (createdUserId) {
        await pool.query("delete from users where id = ?", [createdUserId]);
      }
    }
  });
});
