import { createRoute } from "@hono/zod-openapi";
import type { AuthorizationGuard } from "@repo/authorization/hono";
import type { MiddlewareHandler } from "hono";

import type { Env } from "@/lib/context";
import type { PublicAccessGuard } from "@/middlewares/guard/is-public-access";

export type RouteGuard = AuthorizationGuard<Env> | PublicAccessGuard;

export type RouteOptions = Parameters<typeof createRoute>[0] & {
  guard: RouteGuard;
};

export type Route<
  P extends string,
  R extends Omit<RouteOptions, "path"> & {
    path: P;
  },
> = ReturnType<typeof createRoute<P, Omit<R, "guard">>>;

export const createRouteConfig = <
  P extends string,
  R extends Omit<RouteOptions, "path"> & {
    path: P;
  },
>({
  guard,
  ...routeConfig
}: R): Route<P, R> => {
  const middleware: MiddlewareHandler[] = [guard];
  const configuredMiddleware = routeConfig.middleware;

  if (configuredMiddleware) {
    middleware.push(
      ...(Array.isArray(configuredMiddleware)
        ? configuredMiddleware
        : [configuredMiddleware])
    );
  }

  return createRoute({
    ...routeConfig,
    middleware,
  });
};
