import { Pool } from "pg";
import type { PoolClient, PoolConfig } from "pg";

export type DbPool = Pool;

export type DbClient = PoolClient;

export type Executor = Pool | PoolClient;

export const createPgPool = (config: PoolConfig): Pool => new Pool(config);

const isPool = (executor: Executor): executor is Pool => "connect" in executor;

export const withTransaction = async <T>(
  executor: Executor,
  fn: (tx: PoolClient) => Promise<T>
): Promise<T> => {
  if (!isPool(executor)) {
    const savepoint = `sp_${crypto.randomUUID().replaceAll("-", "")}`;
    await executor.query(`savepoint ${savepoint}`);

    try {
      const result = await fn(executor);
      await executor.query(`release savepoint ${savepoint}`);

      return result;
    } catch (error) {
      await executor.query(`rollback to savepoint ${savepoint}`);
      throw error;
    }
  }

  const client = await executor.connect();

  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");

    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
};
