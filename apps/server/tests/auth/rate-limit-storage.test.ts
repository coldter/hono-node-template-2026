import { describe, expect, it, vi } from "vitest";

import { createRedisRateLimitStorage } from "@/modules/auth/rate-limit-storage";

const makeFakeRedis = () => {
  const counts = new Map<string, number>();

  return {
    counts,
    eval: vi.fn<
      (
        script: string,
        options: { keys: string[]; arguments: string[] }
      ) => Promise<number[]>
    >((_script, { keys, arguments: args }) => {
      const key = keys[0] ?? "";
      const windowMs = Number(args[0] ?? 60_000);
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);

      return Promise.resolve([next, windowMs]);
    }),
  };
};

describe(createRedisRateLimitStorage, () => {
  it("atomically increments under a namespaced key via Lua and blocks past max", async () => {
    const fake = makeFakeRedis();

    const storage = createRedisRateLimitStorage(
      () => Promise.resolve(fake),
      60
    );

    const rule = { max: 2, window: 60 };

    await expect(storage.consume("key1", rule)).resolves.toStrictEqual({
      allowed: true,
      retryAfter: null,
    });
    await expect(storage.consume("key1", rule)).resolves.toStrictEqual({
      allowed: true,
      retryAfter: null,
    });

    const blocked = await storage.consume("key1", rule);

    expect(blocked.allowed).toBeFalsy();
    expect(blocked.retryAfter).toBe(60);
    expect(fake.eval).toHaveBeenCalledWith(expect.stringContaining("INCR"), {
      arguments: ["60000"],
      keys: ["ba-rate-limit:key1"],
    });
  });
});
