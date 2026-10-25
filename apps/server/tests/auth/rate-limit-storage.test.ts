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
  it("round-trips entries under a namespaced key with a double-window TTL", async () => {
    const fake = makeFakeRedis();

    const storage = createRedisRateLimitStorage(
      () => Promise.resolve(fake),
      60
    );

    const entry = { count: 3, key: "key1", lastRequest: 1000 };

    await storage.set("key1", entry);

    await expect(storage.get("key1")).resolves.toStrictEqual(entry);
    expect(fake.setEx).toHaveBeenCalledWith(
      "ba-rate-limit:key1",
      120,
      JSON.stringify(entry)
    );
  });
});
