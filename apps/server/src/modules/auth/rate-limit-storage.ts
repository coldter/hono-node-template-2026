interface RateLimitRedisClient {
  eval: (
    script: string,
    options: { keys: string[]; arguments: string[] }
  ) => Promise<unknown>;
}

const KEY_PREFIX = "ba-rate-limit:";

const CONSUME_LUA_SCRIPT = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local pttl = redis.call("PTTL", KEYS[1])
if pttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  pttl = tonumber(ARGV[1])
end
return { current, pttl }
`;

export const createRedisRateLimitStorage = (
  getClient: () => Promise<RateLimitRedisClient>,
  defaultWindowSeconds: number
) => {
  const consume = async (
    key: string,
    rule: { window: number; max: number }
  ): Promise<{ allowed: boolean; retryAfter: number | null }> => {
    const client = await getClient();
    const windowSeconds = rule.window > 0 ? rule.window : defaultWindowSeconds;
    const windowMs = windowSeconds * 1000;

    const result = await client.eval(CONSUME_LUA_SCRIPT, {
      arguments: [String(windowMs)],
      keys: [KEY_PREFIX + key],
    });

    const [rawCount, rawPttl] = Array.isArray(result) ? result : [1, windowMs];
    const count = Number(rawCount);
    const pttlMs = Number(rawPttl);

    if (count > rule.max) {
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil(pttlMs / 1000)),
      };
    }

    return { allowed: true, retryAfter: null };
  };

  return { consume };
};
