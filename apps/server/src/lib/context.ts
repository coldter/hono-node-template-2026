import type { HttpBindings } from "@hono/node-server";
import type { AppActor } from "@repo/shared/authorization";
import type { RequestIdVariables } from "hono/request-id";

import type { AuditContext } from "@/lib/audit-context";
import type { auth } from "@/modules/auth/instance";

export interface Env {
  Variables: RequestIdVariables & {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
    actor: AppActor | null;
    otel: { traceId: string | null; spanId: string | null } | null;
    auditContext: AuditContext;
  };
  Bindings: HttpBindings;
}
