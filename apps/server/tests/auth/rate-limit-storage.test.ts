import { describe, expect, it, vi } from "vitest";

import { createRedisRateLimitStorage } from "@/modules/auth/rate-limit-storage";

const makeFakeRedis = () => {
  const store = new Map<string, string>();

  return {
    get: vi.fn<(key: string) => Promise<string | null>>((key) =>
      Promise.resolve(store.get(key) ?? null)
    ),
    setEx: vi.fn<(key: string, ttl: number, value: string) => Promise<string>>(
      (key, _ttl, value) => {
        store.set(key, value);

        return Promise.resolve("OK");
      }
    ),
    store,
  };
};

describe(createRedisRateLimitStorage, () => {
  it("tracks hits under a namespaced key with a double-window TTL and blocks past max", async () => {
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
    expect(blocked.retryAfter).toBeGreaterThan(0);
    expect(fake.setEx).toHaveBeenCalledWith(
      "ba-rate-limit:key1",
      120,
      expect.any(String)
    );
  });
});
