import { PAGINATION_DEFAULTS } from "@repo/shared/pagination";
import { USER_STATUS_VALUES } from "@repo/shared/users";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { Authorized } from "@/components/authorized";
import { authorizerForUser } from "@/hooks/use-authorization";
import { PermissionDenied } from "@/modules/permissions/permission-denied";
import { UsersPage } from "@/modules/users/pages/users-page";
import { usersListQueryOptions } from "@/modules/users/query";

const usersSearchSchema = z.object({
  order: z.enum(["asc", "desc"]).optional(),
  page: z.number().optional().catch(PAGINATION_DEFAULTS.PAGE),
  perPage: z.number().optional().catch(PAGINATION_DEFAULTS.PER_PAGE),
  role: z.string().optional(),
  search: z.string().optional(),
  sort: z.string().optional(),
  status: z.enum(USER_STATUS_VALUES).optional(),
});

export type UsersSearch = z.infer<typeof usersSearchSchema>;

const usersListParams = (search: UsersSearch) => ({
  order: search.order ?? PAGINATION_DEFAULTS.ORDER,
  page: Math.max(1, search.page ?? PAGINATION_DEFAULTS.PAGE),
  perPage: search.perPage ?? PAGINATION_DEFAULTS.PER_PAGE,
  role: search.role,
  search: search.search,
  sort: search.sort ?? "createdAt",
  status: search.status,
});

export const Route = createFileRoute("/(protected)/users/")({
  component: () => (
    <Authorized
      fallback={<PermissionDenied requiredPermission="user:list" />}
      permission="user:list"
    >
      <UsersPage />
    </Authorized>
  ),
  loader: async ({ context, deps }) => {
    const { queryClient, session } = context;

    if (authorizerForUser(session?.user).can("user:list")) {
      await queryClient.prefetchQuery(
        usersListQueryOptions(usersListParams(deps))
      );
    }
  },
  loaderDeps: ({ search }) => search,
  validateSearch: usersSearchSchema,
});
