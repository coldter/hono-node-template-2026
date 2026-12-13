import type {
  HonoConfigProps,
  HonoConfigType,
  RedisClient,
  Store,
} from "hono-rate-limiter";
import { rateLimiter, RedisStore } from "hono-rate-limiter";
import { HTTPException } from "hono/http-exception";

import { env } from "@/env";
import type { Env } from "@/lib/context";
import {
  getClientAddressInfo,
  resolveClientIp,
  resolveClientIpFromParts,
} from "@/lib/ip";
import { logger } from "@/lib/logger";
import { recordRateLimitRejection } from "@/lib/metrics";
import { getRedis, isRedisEnabled } from "@/lib/redis";
import { isHealthCheckPath } from "@/middlewares/request-log";

const REJECTION_LOG_SAMPLE_RATE = 50;
let rejectionCount = 0;

const createLazyRedisClient = (): RedisClient => ({
  decr: async (key) => {
    const client = await getRedis();

    return client.decr(key);
  },
  del: async (key) => {
    const client = await getRedis();

    return client.del(key);
  },
  evalsha: async <TArgs extends unknown[], TData = unknown>(
    sha1: string,
    keys: string[],
    args: TArgs
  ) => {
    const client = await getRedis();

    // SAFETY: Redis Lua scripts return structured replies matching hono-rate-limiter's RedisStore expectations.
    return (await client.evalSha(sha1, {
      arguments: args.map(String),
      keys,
    })) as TData;
  },
  scriptLoad: async (script) => {
    const client = await getRedis();

    return client.scriptLoad(script);
  },
});

const createRedisRateLimitStore = (): Store<Env> => {
  let store: RedisStore<Env> | null = null;
  let capturedOptions: HonoConfigType<Env> | null = null;

  const ensureStore = (): RedisStore<Env> => {
    if (!store) {
      store = new RedisStore<Env>({
        client: createLazyRedisClient(),
        prefix: "global-rl:",
      });

      if (capturedOptions) {
        store.init(capturedOptions);
      }
    }

    return store;
  };

  return {
    decrement: (key) => ensureStore().decrement(key),
    get: (key) => ensureStore().get(key),
    increment: (key) => ensureStore().increment(key),
    init: (options) => {
      capturedOptions = options;
    },
    prefix: "global-rl:",
    resetKey: (key) => ensureStore().resetKey(key),
  };
};

const baseRateLimitOptions = {
  handler: (c) => {
    recordRateLimitRejection("limit_exceeded");
    rejectionCount += 1;

    if (rejectionCount % REJECTION_LOG_SAMPLE_RATE === 1) {
      logger.warn("rate limit exceeded", {
        key: resolveClientIp(c),
        method: c.req.method,
        path: c.req.path,
        rejectionCount,
      });
    }

    throw new HTTPException(429, {
      message: "Too many requests, please try again later.",
    });
  },
  keyGenerator: (c) => {
    const { forwardedFor, realIp, remoteAddress } = getClientAddressInfo(c);

    const key = resolveClientIpFromParts({
      forwardedFor: forwardedFor ?? null,
      realIp: realIp ?? null,
      remoteAddress: remoteAddress ?? null,
      trustProxy: env.TRUST_PROXY,
    });

    if (key) {
      return key;
    }

    logger.warn("rate limit key unresolvable, failing closed with 429", {
      hasForwardedFor: Boolean(forwardedFor),
      hasRemoteAddress: Boolean(remoteAddress),
      method: c.req.method,
      path: c.req.path,
      trustProxy: env.TRUST_PROXY,
    });
    recordRateLimitRejection("fail_closed");
    throw new HTTPException(429, {
      message: "Too many requests, please try again later.",
    });
  },
  limit: 1000,
  skip: (c) => isHealthCheckPath(c.req.path),
  windowMs: 60_000,
} satisfies HonoConfigProps<Env>;

export const globalRateLimitMW = rateLimiter<Env>(
  isRedisEnabled()
    ? { ...baseRateLimitOptions, store: createRedisRateLimitStore() }
    : baseRateLimitOptions
);
