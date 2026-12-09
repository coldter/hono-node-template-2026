import { toMysqlUtcDatetime } from "@repo/db/client";
import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import {
  countAuditLogs,
  createAuditLog,
  listAuditLogs,
} from "@repo/db/queries/audit-logs";
import type { AuditLogMetadata } from "@repo/shared/audit";
import {
  createPaginatedResponse,
  createSortValidator,
  getPaginationParams,
} from "@repo/shared/pagination";
import type { Json } from "reylo";

import { db } from "@/db";
import type { Executor } from "@/db";
import type {
  CreateAuditLogInput,
  FindAuditLogsQuery,
} from "@/modules/audit-logs/types";

const toAuditSort = createSortValidator([
  "actorType",
  "createdAt",
  "event",
  "ipAddress",
  "targetType",
]);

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
      filterBase.startDate = toMysqlUtcDatetime(startDate);
    }

    if (endDate) {
      filterBase.endDate = toMysqlUtcDatetime(endDate);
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
