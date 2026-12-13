import { OpenAPIHono } from "@hono/zod-openapi";
import { toUtcIso } from "@repo/db/client";
import { getAccountSummaryById } from "@repo/db/queries/users";
import { HTTPException } from "hono/http-exception";

import { db } from "@/db";
import type { Env } from "@/lib/context";
import { notificationService } from "@/modules/notifications/service";
import { defaultHook } from "@/utils/default-hook";

import usersRoutes from "./routes";

const app = new OpenAPIHono<Env>({ defaultHook });

const usersHandler = app.openapi(usersRoutes.getMyAccount, async (c) => {
  const currentUser = c.get("user");

  if (!currentUser) {
    throw new HTTPException(401, { message: "Unauthorized" });
  }

  const [account, unreadCount] = await Promise.all([
    getAccountSummaryById.run(db, { id: currentUser.id }),
    notificationService.getUnreadCount(currentUser.id),
  ]);

  if (!account) {
    throw new HTTPException(404, { message: "User not found" });
  }

  return c.json(
    {
      notifications: { unreadCount },
      profile: {
        createdAt: toUtcIso(account.createdAt),
        email: account.email,
        emailVerified: Boolean(account.emailVerified),
        id: account.id,
        image: account.image,
        name: account.name,
        updatedAt: toUtcIso(account.updatedAt),
      },
    },
    200
  );
});

export default usersHandler;
