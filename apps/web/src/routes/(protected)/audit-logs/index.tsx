import { createFileRoute } from "@tanstack/react-router";
import * as z from "zod/mini";
import { catch as catchSchema } from "zod/mini";

import { Authorized } from "@/components/authorized";
import { authorizerForUser } from "@/hooks/use-authorization";
import { AuditLogs } from "@/modules/audit-logs";
import { auditLogsListQueryOptions } from "@/modules/audit-logs/query";
import { PermissionDenied } from "@/modules/permissions";

export const auditLogsSearchSchema = z.object({
  actorId: z.optional(z.string()),
  event: z.optional(z.string()),
  order: z.optional(z.enum(["asc", "desc"])),
  page: catchSchema(z.optional(z.number()), 1),
  perPage: catchSchema(z.optional(z.number()), 20),
  sort: z.optional(z.string()),
  targetType: z.optional(z.enum(["user", "role", "session"])),
});

export type AuditLogsSearch = z.infer<typeof auditLogsSearchSchema>;

const auditLogsListParams = (search: AuditLogsSearch) => ({
  actorId: search.actorId,
  event: search.event,
  order: search.order ?? ("desc" as const),
  page: Math.max(1, search.page ?? 1),

  perPage: 20,
  sort: search.sort ?? "createdAt",
  targetType: search.targetType,
});

export const Route = createFileRoute("/(protected)/audit-logs/")({
  component: () => (
    <Authorized
      action="list"
      fallback={<PermissionDenied requiredPermission="audit-log:list" />}
      resource="audit-log"
    >
      <AuditLogs />
    </Authorized>
  ),
  loader: async ({ context, deps }) => {
    const { queryClient, session } = context;

    if (authorizerForUser(session?.user).can("audit-log", "list")) {
      await queryClient.prefetchQuery(
        auditLogsListQueryOptions(auditLogsListParams(deps))
      );
    }
  },
  loaderDeps: ({ search }) => search,
  validateSearch: auditLogsSearchSchema,
});
