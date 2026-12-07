import type { UserTarget } from "@repo/shared/authorization";
import type { Context } from "hono";

import type { Env } from "@/lib/context";

export const loadCurrentUserTarget = (c: Context<Env>): UserTarget | null => {
  const currentUser = c.get("user");

  return currentUser ? { id: currentUser.id } : null;
};

export const loadUserTarget = (c: Context<Env>): UserTarget | null => {
  const userId = c.req.param("userId");

  return userId ? { id: userId } : null;
};
