import { createAuthorize } from "@repo/authorization/hono";
import { authorization, buildActor } from "@repo/shared/authorization";
import type { AppActor } from "@repo/shared/authorization";
import type { Context } from "hono";

import type { Env } from "@/lib/context";
import { logger } from "@/lib/logger";

const resolveActor = (c: Context<Env>): AppActor | null => {
  const cached = c.get("actor");

  if (cached !== undefined) {
    return cached;
  }

  const user = c.get("user");
  const actor = user ? buildActor(user) : null;

  c.set("actor", actor);

  return actor;
};

export const authorize = createAuthorize(authorization, {
  onError: ({ action, cause, path, resource }) => {
    logger.error("Authorization policy evaluation failed", {
      action,
      cause:
        cause instanceof Error
          ? { message: cause.message, name: cause.name }
          : String(cause ?? "unknown"),
      path,
      resource,
    });
  },
  resolveActor,
});
