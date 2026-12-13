import { createMysqlPool, getPoolStats } from "@repo/db/client";
import type { DbPool } from "@repo/db/client";

import { env } from "@/env";
import { registerDbPoolGauges } from "@/lib/metrics";
import { registerReyloObservability } from "@/lib/reylo-observability";

export {
  type Executor,
  getAffectedRows,
  withTransaction,
} from "@repo/db/client";

type DB = DbPool;

export const isDbSkipped =
  env.SKIP_DB ||
  (process.env.NODE_ENV === "test" &&
    !env.DATABASE_URL &&
    !env.DATABASE_TEST_URL);

const initializeDb = (): DB => {
  if (isDbSkipped) {
    // SAFETY: when the database is skipped, queries are disabled and this value is only passed around, never called.
    return Object.create(null) as DB;
  }

  const uri =
    env.NODE_ENV === "test" && env.DATABASE_TEST_URL
      ? env.DATABASE_TEST_URL
      : env.DATABASE_URL;

  const pool = createMysqlPool({
    connectTimeout: 10_000,
    connectionLimit: env.DB_POOL_MAX,
    idleTimeout: 30_000,
    maxIdle: env.DB_POOL_MAX,
    uri,
  });

  registerReyloObservability();
  registerDbPoolGauges(getPoolStats(pool));

  return pool;
};

export const db: DB = initializeDb();

export const closeDb = async (): Promise<void> => {
  if (isDbSkipped) {
    return;
  }

  await db.end();
};
