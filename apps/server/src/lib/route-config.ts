import { createRoute } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

type NonEmptyMiddlewareTuple = [MiddlewareHandler, ...MiddlewareHandler[]];

export type RouteOptions = Parameters<typeof createRoute>[0] & {
  guard: MiddlewareHandler | NonEmptyMiddlewareTuple;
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
  const initGuard = Array.isArray(guard) ? guard : [guard];
  const middleware = [...initGuard];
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
