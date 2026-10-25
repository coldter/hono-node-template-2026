import type { MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";

import type { Env } from "@/lib/context";

export const isPublicAccess: MiddlewareHandler<Env> = createMiddleware<Env>(
  (_, next): Promise<void> => next()
);
