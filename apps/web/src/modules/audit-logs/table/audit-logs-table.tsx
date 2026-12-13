import { getRouteApi } from "@tanstack/react-router";
import { useTable } from "@tanstack/react-table";
import { useEffect, useState } from "react";

import {
  createTableNavigate,
  useTableUrlState,
} from "@/hooks/use-table-url-state";
import {
  DataTable,
  DataTablePagination,
  dataTableFeatures,
} from "@/modules/data-table";
import { Main } from "@/modules/layout/main";

import { AuditLogDetailSheet } from "../detail/audit-log-detail-sheet";
import { useAuditLogsQuery } from "../query";
import { auditLogsColumns } from "./columns";
import type { AuditLog } from "./columns";
import { AuditLogsFilters } from "./filters";
import { AuditLogsHeader } from "./header";

const auditLogsRoute = getRouteApi("/(protected)/audit-logs/");

export const AuditLogsTable = () => {
  const routeNavigate = auditLogsRoute.useNavigate();
  const search = auditLogsRoute.useSearch();
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const tableNavigate = createTableNavigate(routeNavigate);

  const {
    pagination,
    onPaginationChange,
    sorting,
    onSortingChange,
    ensurePageInRange,
  } = useTableUrlState({
    navigate: tableNavigate,
    pagination: {
      defaultPage: 1,
      defaultPageSize: 20,
    },
    search,
    sorting: {
      defaultOrder: "desc",
      defaultSort: "createdAt",
    },
  });

  const { data, isLoading, isError } = useAuditLogsQuery({
    actorId: search.actorId,
    event: search.event,
    order: sorting[0]?.desc ? "desc" : "asc",
    page: pagination.pageIndex + 1,
    perPage: pagination.pageSize,
    sort: sorting[0]?.id,
    targetType: search.targetType,
  });

  const pageCount = data?.meta.pageCount ?? 0;

  useEffect(() => {
    ensurePageInRange(pageCount);
  }, [pageCount, ensurePageInRange]);

  const table = useTable({
    columns: auditLogsColumns,
    data: data?.data ?? [],
    features: dataTableFeatures,
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    onPaginationChange,
    onSortingChange,
    pageCount,
    state: { pagination, sorting },
  });

  const handleRowClick = (log: AuditLog) => {
    setSelectedLog(log);
    setDetailOpen(true);
  };

  return (
    <Main className="space-y-4">
      <AuditLogsHeader totalCount={data?.meta.total} />

      <AuditLogsFilters navigate={tableNavigate} search={search} />

      <DataTable
        columns={auditLogsColumns}
        data={data?.data ?? []}
        emptyMessage="No audit logs found."
        getRowAriaLabel={(log) => `View audit log ${log.id}`}
        isError={isError}
        isLoading={isLoading}
        onRowClick={handleRowClick}
        table={table}
      />

      <DataTablePagination table={table} />

      <AuditLogDetailSheet
        log={selectedLog}
        onOpenChange={setDetailOpen}
        open={detailOpen}
      />
    </Main>
  );
};
