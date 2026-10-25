import type { SortOrder } from "@repo/shared/pagination";
import { asc, desc } from "drizzle-orm";
import type { Column, SQL } from "drizzle-orm";

export type { PaginationQuery } from "@repo/shared/pagination";

export {
  createPaginatedResponse,
  createPaginatedResponseSchema,
  getPaginationParams,
  paginationQuerySchema,
} from "@repo/shared/pagination";

export const buildOrderBy = <T extends Record<string, Column>>(
  columns: T,
  sort: string | undefined,
  order: SortOrder,
  fallback: T[keyof T]
): SQL => {
  // SAFETY: Object.hasOwn confirmed that sort is an own key of columns.
  const column =
    sort !== undefined && Object.hasOwn(columns, sort)
      ? columns[sort as keyof T]
      : fallback;

  return order === "asc" ? asc(column) : desc(column);
};
