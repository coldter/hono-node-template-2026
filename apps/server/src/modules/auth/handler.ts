import { OpenAPIHono } from "@hono/zod-openapi";

import type { Env } from "@/lib/context";

import { auth } from "./instance";

const authRouteHandler = new OpenAPIHono<Env>();

authRouteHandler.on(["POST", "GET"], "/*", (c) => auth.handler(c.req.raw));

export default authRouteHandler;
