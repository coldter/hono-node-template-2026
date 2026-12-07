import { createPgPool } from "@repo/db/client";
import type { DbPool } from "@repo/db/client";

import { env } from "@/env";
import { logger } from "@/lib/logger";
import { registerDbPoolGauges } from "@/lib/metrics";
import { registerReyloObservability } from "@/lib/reylo-observability";

export { type Executor, withTransaction } from "@repo/db/client";

export type DB = DbPool;

export const isDbSkipped =
  env.SKIP_DB ||
  (process.env.NODE_ENV === "test" &&
    !env.DATABASE_URL &&
    !env.DATABASE_TEST_URL);

const initializeDb = (): DB => {
  if (isDbSkipped) {
    // SAFETY: when the database is skipped, queries are disabled and this value is only passed around, never called.
    return {} as DB;
  }

  const connectionString =
    env.NODE_ENV === "test" && env.DATABASE_TEST_URL
      ? env.DATABASE_TEST_URL
      : env.DATABASE_URL;

  const pool = createPgPool({
    connectionString,
    connectionTimeoutMillis: 10_000,
    idle_in_transaction_session_timeout: 30_000,
    idleTimeoutMillis: 30_000,
    max: env.DB_POOL_MAX,
    min: 0,
    statement_timeout: 30_000,
  });

  pool.on("error", (error) => {
    logger.error("Postgres pool idle client error", {
      message: error.message,
      stack: error.stack,
    });
  });

  registerReyloObservability();
  registerDbPoolGauges(pool);

  return pool;
};

export const db: DB = initializeDb();

export const closeDb = async (): Promise<void> => {
  if (isDbSkipped) {
    return;
  }

  await db.end();
};
