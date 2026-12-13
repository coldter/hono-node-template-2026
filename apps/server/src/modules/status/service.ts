import { setTimeout as delay } from "node:timers/promises";

import { logger } from "@/lib/logger";

export interface ReadinessChecks {
  database: boolean;
  redis: boolean;
}

export interface ReadinessDependencies {
  database: (() => Promise<void>) | null;
  redis: () => Promise<void>;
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

const runProbe = async (
  name: string,
  probe: (() => Promise<void>) | null,
  timeoutMs: number
): Promise<boolean> => {
  if (probe === null) {
    return true;
  }

  try {
    await withProbeTimeout(probe(), timeoutMs);

    return true;
  } catch (error) {
    logger.warn(`readiness: ${name} probe failed`, {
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
    runProbe("database", dependencies.database, timeoutMs),
    runProbe("redis", dependencies.redis, timeoutMs),
  ]);

  return { database, redis };
};
