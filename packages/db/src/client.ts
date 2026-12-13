import type { Pool as CallbackPool } from "mysql2";
import { createPool } from "mysql2/promise";
import type {
  Pool,
  PoolConnection,
  PoolOptions,
  RowDataPacket,
} from "mysql2/promise";
import type { Json } from "reylo";

export type DbPool = Pool;

export type Executor = Pool | PoolConnection;

export interface MysqlPoolStats {
  readonly totalCount: number;
  readonly idleCount: number;
  readonly waitingCount: number;
}

export const MYSQL_ER_DUP_ENTRY = 1062;

export const asJsonObjectOrNull = (
  value: Json | null | undefined
): Record<string, Json> | null => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const out: Record<string, Json> = {};

  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) {
      out[key] = entry;
    }
  }

  return out;
};

export const asStringArray = (value: Json | null | undefined): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

const TZ_SUFFIX = /(?:Z|[+-]\d{2}:\d{2})$/u;

export const toUtcIso = (value: string): string =>
  TZ_SUFFIX.test(value) ? value : `${value}Z`;

export const toNullableUtcIso = (value: string | null): string | null =>
  value === null ? null : toUtcIso(value);

export const parseUtcTimestamp = (value: string): number =>
  Date.parse(toUtcIso(value));

const LIKE_SPECIAL_CHARS = /[%_\\]/gu;

export const escapeLikePattern = (value: string): string =>
  value.replaceAll(LIKE_SPECIAL_CHARS, String.raw`\$&`);

export const toMysqlUtcDatetime = (value: Date | string): string => {
  const date = value instanceof Date ? value : new Date(toUtcIso(value));

  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid date value: ${String(value)}`);
  }

  return date.toISOString().slice(0, 23).replace("T", " ");
};

export const createMysqlPool = (config: PoolOptions): Pool =>
  createPool({
    timezone: "Z",
    waitForConnections: true,
    ...config,
  });

const isPool = (executor: Executor): executor is Pool =>
  "getConnection" in executor;

interface InternalMysqlPool extends CallbackPool {
  readonly _allConnections?: { readonly length: number };
  readonly _freeConnections?: { readonly length: number };
  readonly _connectionQueue?: { readonly length: number };
}

export const getPoolStats = (pool: Pool): MysqlPoolStats => {
  // SAFETY: mysql2 callback Pool exposes internal connection queues used for observability gauges.
  const internal = pool.pool as InternalMysqlPool;

  return {
    get idleCount() {
      return internal?._freeConnections?.length ?? 0;
    },
    get totalCount() {
      return internal?._allConnections?.length ?? 0;
    },
    get waitingCount() {
      return internal?._connectionQueue?.length ?? 0;
    },
  };
};

export const getAffectedRows = async (tx: PoolConnection): Promise<number> => {
  const [rows] = await tx.query<
    (RowDataPacket & { affected: number | bigint })[]
  >("select row_count() as affected");

  return Number(rows[0]?.affected ?? 0);
};

export const withTransaction = async <T>(
  executor: Executor,
  fn: (tx: PoolConnection) => Promise<T>
): Promise<T> => {
  if (!isPool(executor)) {
    const savepoint = `sp_${crypto.randomUUID().replaceAll("-", "")}`;
    await executor.query(`savepoint ${savepoint}`);

    try {
      const result = await fn(executor);
      await executor.query(`release savepoint ${savepoint}`);

      return result;
    } catch (error) {
      try {
        await executor.query(`rollback to savepoint ${savepoint}`);
      } catch {
        // Preserve the original failure when rollback itself fails (e.g. dropped connection).
      }
      throw error;
    }
  }

  const connection = await executor.getConnection();

  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();

    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Preserve the original failure when rollback itself fails (e.g. dropped connection).
    }
    throw error;
  } finally {
    connection.release();
  }
};
