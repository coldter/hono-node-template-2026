import { flexRender, useTable } from "@tanstack/react-table";
import type { RowData } from "@tanstack/react-table";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/modules/ui/table";

import { dataTableFeatures } from "./features";
import { TableEmpty } from "./table-empty";
import { TableError } from "./table-error";
import { TableSkeleton } from "./table-skeleton";
import type { DataTableProps } from "./types";

export const DataTable = <TData extends RowData>({
  columns,
  data,
  isLoading,
  isError,
  emptyMessage,
  getRowAriaLabel,
  onRowClick,
  pagination,
  sorting,
  table: tableFromProps,
  ...tableProps
}: DataTableProps<TData>) => {
  const internalTable = useTable({
    columns,
    data,
    features: dataTableFeatures,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    state: {
      ...(pagination ? { pagination } : {}),
      ...(sorting ? { sorting } : {}),
    },
    ...tableProps,
  });

  const table = tableFromProps ?? internalTable;
  const visibleColumnCount = Math.max(
    table.getVisibleLeafColumns().length,
    columns.length
  );

  const renderContent = () => {
    if (isError) {
      return <TableError colSpan={visibleColumnCount} />;
    }

    if (isLoading) {
      return <TableSkeleton columnCount={visibleColumnCount} />;
    }

    const { rows } = table.getRowModel();

    if (rows.length === 0) {
      return <TableEmpty colSpan={visibleColumnCount} message={emptyMessage} />;
    }

    return rows.map((row) => (
      <TableRow
        aria-label={getRowAriaLabel?.(row.original)}
        className={onRowClick ? "cursor-pointer transition-colors" : undefined}
        data-state={row.getIsSelected() && "selected"}
        key={row.id}
        onClick={onRowClick ? () => onRowClick(row.original) : undefined}
        onKeyDown={
          onRowClick
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onRowClick(row.original);
                }
              }
            : undefined
        }
        tabIndex={onRowClick ? 0 : undefined}
      >
        {row.getVisibleCells().map((cell) => (
          <TableCell key={cell.id}>
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </TableCell>
        ))}
      </TableRow>
    ));
  };

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>{renderContent()}</TableBody>
      </Table>
    </div>
  );
};
