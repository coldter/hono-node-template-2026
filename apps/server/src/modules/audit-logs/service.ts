import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import {
  countAuditLogs,
  createAuditLog,
  listAuditLogs,
} from "@repo/db/queries/audit-logs";
import type { Json } from "reylo";

import { db } from "@/db";
import type { Executor } from "@/db";
import type {
  AuditLogMetadata,
  CreateAuditLogInput,
  FindAuditLogsQuery,
} from "@/modules/audit-logs/types";
import {
  createPaginatedResponse,
  getPaginationParams,
} from "@/utils/pagination";

const AUDIT_SORT_COLUMNS = [
  "actorType",
  "createdAt",
  "event",
  "ipAddress",
  "targetType",
] as const;

type AuditSortColumn = (typeof AUDIT_SORT_COLUMNS)[number];

const VALID_AUDIT_SORTS = new Set<string>(AUDIT_SORT_COLUMNS);

const toAuditSort = (sort: string | undefined): AuditSortColumn | undefined => {
  if (sort !== undefined && VALID_AUDIT_SORTS.has(sort)) {
    // SAFETY: VALID_AUDIT_SORTS contains exactly the union values of AuditSortColumn.
    return sort as AuditSortColumn;
  }

  return undefined;
};

const toJsonObject = (
  value: AuditLogMetadata | undefined
): Record<string, Json> | null => {
  if (value === undefined) {
    return null;
  }

  // SAFETY: AuditLogMetadata values are JSON-serializable scalars, arrays, and FieldChange records.
  return value as Record<string, Json>;
};

export const auditLogService = {
  create(input: CreateAuditLogInput, executor: Executor = db) {
    return createAuditLog.run(executor, {
      actor_id: input.actorId ?? null,
      actor_type: input.actorType ?? "user",
      event: input.event,
      id: generatePrefixedCuid(ID_PREFIXES.auditLog),
      ip_address: input.ipAddress ?? null,
      metadata: toJsonObject(input.metadata),
      target_id: input.targetId ?? null,
      target_type: input.targetType ?? null,
      user_agent: input.userAgent ?? null,
    });
  },

  async find(query: FindAuditLogsQuery) {
    const { event, actorId, targetId, targetType, startDate, endDate } = query;
    const { perPage, offset, sort, order } = getPaginationParams(query);

    type CountFilters = Parameters<typeof countAuditLogs.run>[1]["filters"];

    type ListFilters = Parameters<typeof listAuditLogs.run>[1]["filters"];

    const filterBase: CountFilters = {};

    if (event) {
      if (event.endsWith(".*")) {
        filterBase.eventPrefix = event.slice(0, -1);
      } else {
        filterBase.eventExact = event;
      }
    }

    if (actorId) {
      filterBase.actorId = actorId;
    }

    if (targetId) {
      filterBase.targetId = targetId;
    }

    if (targetType) {
      filterBase.targetType = targetType;
    }

    if (startDate) {
      filterBase.startDate = startDate;
    }

    if (endDate) {
      filterBase.endDate = endDate;
    }

    const listFilters: ListFilters = {
      ...filterBase,
      order,
    };

    const validatedSort = toAuditSort(sort);

    if (validatedSort) {
      listFilters.sort = validatedSort;
    }

    const [data, countResult] = await Promise.all([
      listAuditLogs.run(db, {
        filters: listFilters,
        limit: perPage,
        offset,
      }),
      countAuditLogs.run(db, { filters: filterBase }),
    ]);

    return createPaginatedResponse({
      data,
      query,
      total: countResult.total,
    });
  },
};
