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
  onError: ({ cause, path, permission }) => {
    logger.error("Authorization policy evaluation failed", {
      cause:
        cause instanceof Error
          ? { message: cause.message, name: cause.name }
          : String(cause ?? "unknown"),
      path,
      permission,
    });
  },
  resolveActor,
});
