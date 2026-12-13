import { createClient } from "redis";

import { env } from "@/env";
import { logger } from "@/lib/logger";

const createRedisClient = (url: string) => createClient({ url });

type RedisClient = ReturnType<typeof createRedisClient>;

let clientPromise: Promise<RedisClient> | null = null;

export const getRedis = (): Promise<RedisClient> => {
  if (clientPromise) {
    return clientPromise;
  }

  const pending = (async (): Promise<RedisClient> => {
    const client = createRedisClient(env.REDIS_URL);
    client.on("error", (error: Error) => {
      logger.error("Redis client error", { error: error.message });
    });

    try {
      await client.connect();

      return client;
    } catch (error) {
      if (client.isOpen) {
        await client.close().catch(() => {
          // Ignore close failures while unwinding a failed connect.
        });
      }

      throw error;
    }
  })();

  clientPromise = pending;
  void pending.catch(() => {
    if (clientPromise === pending) {
      clientPromise = null;
    }
  });

  return pending;
};

export const closeRedis = async (): Promise<void> => {
  if (!clientPromise) {
    return;
  }

  const pending = clientPromise;
  clientPromise = null;

  try {
    const client = await pending;
    await client.close();
  } catch {
    // Ignore failures from an already-failed initial connection during shutdown.
  }
};
