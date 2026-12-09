import { PAGINATION_DEFAULTS } from "@repo/shared/pagination";
import { createFileRoute } from "@tanstack/react-router";
import * as z from "zod/mini";
import { catch as catchSchema } from "zod/mini";

import { Authorized } from "@/components/authorized";
import { authorizerForUser } from "@/hooks/use-authorization";
import { PermissionDenied } from "@/modules/permissions/permission-denied";
import { UsersPage } from "@/modules/users/pages/users-page";
import { usersListQueryOptions } from "@/modules/users/query";

const usersSearchSchema = z.object({
  order: z.optional(z.enum(["asc", "desc"])),
  page: catchSchema(z.optional(z.number()), PAGINATION_DEFAULTS.PAGE),
  perPage: catchSchema(z.optional(z.number()), PAGINATION_DEFAULTS.PER_PAGE),
  role: z.optional(z.string()),
  search: z.optional(z.string()),
  sort: z.optional(z.string()),
  status: z.optional(z.enum(["active", "inactive", "locked"])),
});

type UsersSearch = z.infer<typeof usersSearchSchema>;

const usersListParams = (search: UsersSearch) => ({
  order: search.order ?? PAGINATION_DEFAULTS.ORDER,
  page: Math.max(1, search.page ?? PAGINATION_DEFAULTS.PAGE),
  perPage: PAGINATION_DEFAULTS.PER_PAGE,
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
