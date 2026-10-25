import { setTimeout as delay } from "node:timers/promises";

import { sql } from "drizzle-orm";

import type { Executor } from "@/db";
import { logger } from "@/lib/logger";

export interface ReadinessChecks {
  database: boolean;

  redis: boolean | null;
}

export interface ReadinessRedis {
  getClient: () => Promise<{ ping: () => Promise<string> }>;
  isEnabled: () => boolean;
}

export interface ReadinessDependencies {
  database: Executor | null;
  redis: ReadinessRedis;
}

const DEFAULT_PROBE_TIMEOUT_MS = 2000;

const withProbeTimeout = async <T>(
  probe: Promise<T>,
  timeoutMs: number
): Promise<T> => {
  const controller = new AbortController();

  const timeout = delay(timeoutMs, undefined, {
    signal: controller.signal,
  }).then(() => {
    throw new Error(`probe timed out after ${timeoutMs}ms`);
  });

  try {
    return await Promise.race([probe, timeout]);
  } finally {
    controller.abort();
  }
};

const probeDatabase = async (
  db: Executor | null,
  timeoutMs: number
): Promise<boolean> => {
  if (db === null) {
    return true;
  }

  try {
    await withProbeTimeout(db.execute(sql`SELECT 1`), timeoutMs);

    return true;
  } catch (error) {
    logger.warn("readiness: database probe failed", {
      error: error instanceof Error ? error.message : String(error),
    });

    return false;
  }
};

const probeRedis = async (
  redis: ReadinessRedis,
  timeoutMs: number
): Promise<boolean | null> => {
  if (!redis.isEnabled()) {
    return null;
  }

  try {
    await withProbeTimeout(
      redis.getClient().then((client) => client.ping()),
      timeoutMs
    );

    return true;
  } catch (error) {
    logger.warn("readiness: redis probe failed", {
      error: error instanceof Error ? error.message : String(error),
    });

    return false;
  }
};

export const checkReadiness = async (
  dependencies: ReadinessDependencies,
  timeoutMs = DEFAULT_PROBE_TIMEOUT_MS
): Promise<ReadinessChecks> => {
  const [database, redis] = await Promise.all([
    probeDatabase(dependencies.database, timeoutMs),
    probeRedis(dependencies.redis, timeoutMs),
  ]);

  return { database, redis };
};
