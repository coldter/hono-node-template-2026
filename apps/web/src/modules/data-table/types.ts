import type {
  ColumnDef,
  OnChangeFn,
  PaginationState,
  RowData,
  SortingState,
  Table,
} from "@tanstack/react-table";

import type { DataTableFeatures } from "./features";

export interface DataTableProps<TData extends RowData> {
  columns: ColumnDef<DataTableFeatures, TData>[];
  data: TData[];
  emptyMessage?: string;
  getRowAriaLabel?: (row: TData) => string;
  isError?: boolean;
  isLoading?: boolean;
  onPaginationChange?: OnChangeFn<PaginationState>;
  onRowClick?: (row: TData) => void;
  onSortingChange?: OnChangeFn<SortingState>;
  pageCount?: number;
  pagination?: PaginationState;
  sorting?: SortingState;
  table?: Table<DataTableFeatures, TData>;
}
