import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

import { createClient } from "redis";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EVENTS, jobs } from "@/lib/events";
import {
  createJobEngine,
  DEFAULT_QUEUE_NAME,
  UnrecoverableError,
} from "@/lib/jobs";
import { registerJobs } from "@/worker";

interface TestEvents {
  "order.created": { orderId: string; total: number };
  "user.ping": { userId: string };
}

const REDIS_TEST_URL = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";

const isRedisReachable = async (url: string): Promise<boolean> => {
  const client = createClient({
    socket: {
      connectTimeout: 300,
      reconnectStrategy: false,
    },
    url,
  });

  client.on("error", () => {
    // Expected when Redis is unavailable (e.g. CI without Redis service).
  });

  try {
    await client.connect();
    await client.ping();

    return true;
  } catch {
    return false;
  } finally {
    if (client.isOpen) {
      await client.close();
    }
  }
};

const cleanupPrefix = async (url: string, prefix: string): Promise<void> => {
  const client = createClient({
    socket: {
      connectTimeout: 500,
      reconnectStrategy: false,
    },
    url,
  });

  try {
    await client.connect();
    const keys = await client.keys(`${prefix}:*`);

    if (keys.length > 0) {
      await client.del(keys);
    }
  } finally {
    if (client.isOpen) {
      await client.close();
    }
  }
};

const redisAvailable = await isRedisReachable(REDIS_TEST_URL);

describe("job engine (unit)", () => {
  it("registers event jobs idempotently and rejects duplicate names", () => {
    const engine = createJobEngine<TestEvents>({
      concurrency: 5,
      enabled: false,
      prefix: "test-unit",
      redisUrl: undefined,
      throwOnError: true,
    });

    const onOrder = engine.defineEventJob({
      handle: (payload) => ({ seen: payload.orderId }),
      name: "order-audit",
      on: "order.created",
    });

    engine.register(onOrder);
    engine.register(onOrder);

    expect(engine.listJobs()).toStrictEqual([
      {
        events: ["order.created"],
        name: "order-audit",
        queue: DEFAULT_QUEUE_NAME,
      },
    ]);

    const duplicate = engine.defineEventJob({
      handle: () => {
        // No-op test handler.
      },
      name: "order-audit",
      on: "user.ping",
    });

    expect(() => engine.register(duplicate)).toThrow(
      'Duplicate job registration: "order-audit"'
    );
  });

  it("skips dispatch and worker startup cleanly when disabled", async () => {
    const engine = createJobEngine<TestEvents>({
      concurrency: 4,
      enabled: false,
      prefix: "test-disabled",
      redisUrl: REDIS_TEST_URL,
      throwOnError: true,
    });

    expect(engine.isEnabled()).toBeFalsy();
    await expect(
      engine.dispatchEvent("user.ping", { userId: "usr_1" })
    ).resolves.toStrictEqual({ dispatched: 0, success: true });

    await engine.startWorkers();
    await engine.stopWorkers();
  });

  it("registers all application jobs on the server event engine", () => {
    registerJobs();

    const registered = jobs.listJobs();

    expect(registered).toStrictEqual(
      expect.arrayContaining([
        {
          events: [EVENTS.USER_CREATED],
          name: "user-onboarding",
          queue: DEFAULT_QUEUE_NAME,
        },
        {
          events: [EVENTS.NOTIFICATION_EMAIL_SEND],
          name: "email-notification",
          queue: DEFAULT_QUEUE_NAME,
        },
        {
          events: [EVENTS.NOTIFICATION_PUSH_SEND],
          name: "push-notification",
          queue: DEFAULT_QUEUE_NAME,
        },
      ])
    );
  });
});

describe.runIf(redisAvailable)("job engine (Redis integration)", () => {
  const activeRuns: {
    engine: ReturnType<typeof createJobEngine<TestEvents>>;
    prefix: string;
  }[] = [];

  afterEach(async () => {
    const runs = activeRuns.splice(0);
    await Promise.all(
      runs.map(async ({ engine, prefix }) => {
        await engine.stopWorkers();
        await cleanupPrefix(REDIS_TEST_URL, prefix);
      })
    );
  });

  it("fans out an event to multiple handlers via node-redis", async () => {
    const prefix = `test-jobs-${randomUUID()}`;

    const engine = createJobEngine<TestEvents>({
      concurrency: 4,
      enabled: true,
      prefix,
      redisUrl: REDIS_TEST_URL,
      throwOnError: true,
    });

    activeRuns.push({ engine, prefix });

    const seenOrders: string[] = [];

    const invoiceJob = engine.defineEventJob({
      handle: (payload) => {
        seenOrders.push(`invoice:${payload.orderId}:${payload.total}`);
      },
      name: "send-invoice",
      on: "order.created",
    });

    const analyticsJob = engine.defineEventJob({
      handle: (payload) => {
        seenOrders.push(`analytics:${payload.orderId}`);
      },
      name: "track-order",
      on: "order.created",
    });

    engine.register(invoiceJob, analyticsJob);
    await engine.startWorkers();

    const dispatched = await engine.dispatchEvent(
      "order.created",
      { orderId: "ord_123", total: 42 },
      { deduplication: { id: "ord_123" } }
    );

    expect(dispatched).toStrictEqual({ dispatched: 2, success: true });

    await vi.waitFor(
      () => {
        expect(seenOrders).toHaveLength(2);
      },
      { interval: 25, timeout: 5000 }
    );

    expect(seenOrders).toStrictEqual(
      expect.arrayContaining(["invoice:ord_123:42", "analytics:ord_123"])
    );
  });

  it("retries transient failures and stops immediately on UnrecoverableError", async () => {
    const prefix = `test-jobs-${randomUUID()}`;

    const engine = createJobEngine<TestEvents>({
      concurrency: 2,
      enabled: true,
      prefix,
      redisUrl: REDIS_TEST_URL,
      throwOnError: true,
    });

    activeRuns.push({ engine, prefix });

    const flakyAttempts: number[] = [];
    let fatalCalls = 0;

    const flakyJob = engine.defineEventJob({
      attempts: 3,
      backoff: { delay: 50, type: "fixed" },
      handle: (_payload, ctx) => {
        flakyAttempts.push(ctx.attempt);

        if (ctx.attempt < 2) {
          throw new Error("transient failure");
        }
      },
      name: "flaky-job",
      on: "user.ping",
    });

    const fatalJob = engine.defineEventJob({
      attempts: 3,
      backoff: { delay: 50, type: "fixed" },
      handle: () => {
        fatalCalls += 1;
        throw new UnrecoverableError("do not retry");
      },
      name: "fatal-job",
      on: "order.created",
    });

    engine.register(flakyJob, fatalJob);
    await engine.startWorkers();

    await engine.dispatchEvent("user.ping", { userId: "usr_a" });
    await engine.dispatchEvent("order.created", { orderId: "ord_b", total: 1 });

    await vi.waitFor(
      () => {
        expect(flakyAttempts).toHaveLength(2);
        expect(fatalCalls).toBe(1);
      },
      { interval: 25, timeout: 5000 }
    );

    await delay(150);

    expect(flakyAttempts).toStrictEqual([1, 2]);
    expect(fatalCalls).toBe(1);
  });
});
