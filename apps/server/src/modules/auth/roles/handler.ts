import { OpenAPIHono } from "@hono/zod-openapi";
import { listActiveRoles } from "@repo/db/queries/roles";

import { db } from "@/db";
import type { Env } from "@/lib/context";
import { defaultHook } from "@/utils/default-hook";

import rolesRoutes from "./routes";

const app = new OpenAPIHono<Env>({ defaultHook });

const rolesHandler = app.openapi(rolesRoutes.listRoles, async (c) => {
  const rolesData = await listActiveRoles.run(db);

  return c.json(
    {
      roles: rolesData.map((role) => ({
        description: role.description ?? "",
        name: role.name,
        slug: role.slug,
      })),
    },
    200
  );
});

export default rolesHandler;
