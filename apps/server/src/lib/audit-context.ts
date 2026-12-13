import type { Context } from "hono";

import type { Env } from "@/lib/context";
import { resolveClientIp } from "@/lib/ip";

export interface AuditContext {
  ipAddress?: string;
  userAgent?: string;
}

export const getAuditContext = (c: Context<Env>): AuditContext => ({
  ipAddress: resolveClientIp(c) ?? undefined,
  userAgent: c.req.header("user-agent") ?? undefined,
});
