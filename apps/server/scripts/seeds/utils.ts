import { hasAnyAuditLog } from "@repo/db/queries/audit-logs";
import { hasAnyUser } from "@repo/db/queries/users";

import { db } from "@/db";

export const isUserSeeded = async (): Promise<boolean> => {
  const result = await hasAnyUser.run(db);

  return result.hasAny;
};

export const isAuditLogsSeeded = async (): Promise<boolean> => {
  const result = await hasAnyAuditLog.run(db);

  return result.hasAny;
};
