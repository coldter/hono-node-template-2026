import { commonErrorResponses } from "@/lib/common-response";
import { createRouteConfig } from "@/lib/route-config";
import { authorize } from "@/middlewares/guard";

import { getMyAccountResponseSchema } from "./schema";

const usersRoutes = {
  getMyAccount: createRouteConfig({
    description:
      "Returns the authenticated user's profile and unread notification count",
    guard: authorize("account:read"),
    method: "get",
    operationId: "getMyAccount",
    path: "/me",
    responses: {
      200: {
        content: {
          "application/json": {
            schema: getMyAccountResponseSchema,
          },
        },
        description: "Account retrieved successfully",
      },
      ...commonErrorResponses,
    },
    summary: "Get current user's account",
    tags: ["users"],
  }),
};

export default usersRoutes;
