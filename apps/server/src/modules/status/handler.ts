import { OpenAPIHono } from "@hono/zod-openapi";
import { healthCheck } from "@repo/db/queries/status";

import { db, isDbSkipped } from "@/db";
import type { Env } from "@/lib/context";
import { getRedis } from "@/lib/redis";
import { defaultHook } from "@/utils/default-hook";

import statusRoutes from "./routes";
import { checkReadiness } from "./service";
import type { ReadinessChecks } from "./service";

type ReadinessCheck = () => Promise<ReadinessChecks>;

const createStatusHandler = (check: ReadinessCheck) => {
  const app = new OpenAPIHono<Env>({ defaultHook });

  return app
    .openapi(statusRoutes.getStatus, (c) =>
      c.json({ status: "ok" as const }, 200)
    )
    .openapi(statusRoutes.getReadiness, async (c) => {
      const checks = await check();
      const ready = checks.database && checks.redis;

      if (!ready) {
        return c.json({ checks, status: "unavailable" as const }, 503);
      }

      return c.json({ checks, status: "ok" as const }, 200);
    });
};

const statusHandler = createStatusHandler(() =>
  checkReadiness({
    database: isDbSkipped
      ? null
      : async () => {
          await healthCheck.run(db);
        },
    redis: async () => {
      const client = await getRedis();
      await client.ping();
    },
  })
);

export default statusHandler;
