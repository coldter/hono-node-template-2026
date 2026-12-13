import { OpenAPIHono } from "@hono/zod-openapi";
import { SYSTEM_ROLES } from "@repo/shared/roles";

import type { Env } from "@/lib/context";
import { defaultHook } from "@/utils/default-hook";

import rolesRoutes from "./routes";

const app = new OpenAPIHono<Env>({ defaultHook });

const rolesHandler = app.openapi(rolesRoutes.listRoles, (c) =>
  c.json(
    {
      roles: Object.values(SYSTEM_ROLES).map((role) => ({
        description: role.description,
        name: role.name,
        slug: role.slug,
      })),
    },
    200
  )
);

export default rolesHandler;
