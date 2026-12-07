import type { Principal } from "@repo/authorization";
import { createAuthorize } from "@repo/authorization/hono";
import {
  authorization,
  buildAuthorizationPrincipal,
} from "@repo/shared/authorization";
import type { Context } from "hono";

import type { Env } from "@/lib/context";

export { getAuthorizedResource } from "@repo/authorization/hono";

const resolvePrincipal = (c: Context<Env>): Principal | null => {
  const cached = c.get("principal");

  if (cached !== undefined) {
    return cached;
  }

  const user = c.get("user");
  const principal = user ? buildAuthorizationPrincipal(user) : null;

  c.set("principal", principal);

  return principal;
};

export const resolvePrincipalFromContext = (
  c: Context<Env>
): Principal | null => resolvePrincipal(c);

export const authorize = createAuthorize<typeof authorization.resources, Env>(
  authorization,
  { resolvePrincipal }
);
