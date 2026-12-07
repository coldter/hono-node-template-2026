import { existsUserById } from "@repo/db/queries/users";
import type { UserAuthorizationResource } from "@repo/shared/authorization";
import type { Context } from "hono";

import { getAuthorizedResource } from "@/auth/middleware";
import { db } from "@/db";
import type { Env } from "@/lib/context";

export const loadCurrentUserResource = (
  c: Context<Env>
): Promise<UserAuthorizationResource | null> => {
  const currentUser = c.get("user");

  return Promise.resolve(currentUser ? { id: currentUser.id } : null);
};

export const loadUserResource = async (
  c: Context<Env>
): Promise<UserAuthorizationResource | null> => {
  const userId = c.req.param("userId");

  if (!userId) {
    return null;
  }

  return await existsUserById.run(db, { id: userId });
};

export const requireAuthorizedUserId = (c: Context<Env>): string =>
  getAuthorizedResource<UserAuthorizationResource>(c).id;
