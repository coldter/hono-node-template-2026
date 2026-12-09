import { TARGET_TYPE_VALUES } from "@repo/shared/audit";
import { PAGINATION_DEFAULTS } from "@repo/shared/pagination";
import { createFileRoute } from "@tanstack/react-router";
import * as z from "zod/mini";
import { catch as catchSchema } from "zod/mini";

import { Authorized } from "@/components/authorized";
import { authorizerForUser } from "@/hooks/use-authorization";
import { auditLogsListQueryOptions } from "@/modules/audit-logs/query";
import { AuditLogsTable } from "@/modules/audit-logs/table/audit-logs-table";
import { PermissionDenied } from "@/modules/permissions/permission-denied";

const auditLogsSearchSchema = z.object({
  actorId: z.optional(z.string()),
  event: z.optional(z.string()),
  order: z.optional(z.enum(["asc", "desc"])),
  page: catchSchema(z.optional(z.number()), PAGINATION_DEFAULTS.PAGE),
  perPage: catchSchema(z.optional(z.number()), PAGINATION_DEFAULTS.PER_PAGE),
  sort: z.optional(z.string()),
  targetType: z.optional(z.enum(TARGET_TYPE_VALUES)),
});

export type AuditLogsSearch = z.infer<typeof auditLogsSearchSchema>;

const auditLogsListParams = (search: AuditLogsSearch) => ({
  actorId: search.actorId,
  event: search.event,
  order: search.order ?? PAGINATION_DEFAULTS.ORDER,
  page: Math.max(1, search.page ?? PAGINATION_DEFAULTS.PAGE),
  perPage: PAGINATION_DEFAULTS.PER_PAGE,
  sort: search.sort ?? "createdAt",
  targetType: search.targetType,
});

export const Route = createFileRoute("/(protected)/audit-logs/")({
  component: () => (
    <Authorized
      fallback={<PermissionDenied requiredPermission="audit-log:list" />}
      permission="audit-log:list"
    >
      <AuditLogsTable />
    </Authorized>
  ),
  loader: async ({ context, deps }) => {
    const { queryClient, session } = context;

    if (authorizerForUser(session?.user).can("audit-log:list")) {
      await queryClient.prefetchQuery(
        auditLogsListQueryOptions(auditLogsListParams(deps))
      );
    }
  },
  loaderDeps: ({ search }) => search,
  validateSearch: auditLogsSearchSchema,
});
