import { SYSTEM_ROLES } from "@repo/shared/roles";
import { USER_STATUS_VALUES } from "@repo/shared/users";
import { getRouteApi } from "@tanstack/react-router";
import { useTable } from "@tanstack/react-table";
import { X } from "lucide-react";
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
import { DataTableViewOptions } from "@/modules/data-table/view-options";
import { Button } from "@/modules/ui/button";
import { Input } from "@/modules/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/modules/ui/select";

import { useUsersQuery } from "../query";
import { isUserStatus, USER_STATUS_CONFIG } from "../types";
import { usersColumns } from "./columns";

const usersRouteApi = getRouteApi("/(protected)/users/");

const roleOptions = Object.values(SYSTEM_ROLES);

export const UsersTable = () => {
  const routeNavigate = usersRouteApi.useNavigate();
  const search = usersRouteApi.useSearch();
  const urlSearch = search.search ?? "";
  const [draftSearch, setDraftSearch] = useState<{
    base: string;
    value: string;
  } | null>(null);
  const searchInput =
    draftSearch && draftSearch.base === urlSearch
      ? draftSearch.value
      : urlSearch;

  const tableNavigate = createTableNavigate(routeNavigate);

  useEffect(() => {
    const trimmed = searchInput.trim();

    if (trimmed === urlSearch) {
      return;
    }

    const timer = setTimeout(() => {
      tableNavigate({
        replace: true,
        search: (prev) => ({
          ...prev,
          page: undefined,
          search: trimmed || undefined,
        }),
      });
    }, 250);

    return () => clearTimeout(timer);
  }, [searchInput, tableNavigate, urlSearch]);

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

  const { data, isLoading, isError } = useUsersQuery({
    order: sorting[0]?.desc ? "desc" : "asc",
    page: pagination.pageIndex + 1,
    perPage: pagination.pageSize,
    role: search.role,
    search: search.search,
    sort: sorting[0]?.id,
    status: search.status,
  });

  const pageCount = data?.meta.pageCount ?? 0;

  useEffect(() => {
    ensurePageInRange(pageCount);
  }, [pageCount, ensurePageInRange]);

  const table = useTable({
    columns: usersColumns,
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

  const hasFilters = Boolean(search.search || search.status || search.role);

  const resetFilters = () => {
    setDraftSearch(null);
    tableNavigate({
      replace: true,
      search: (prev) => ({
        ...prev,
        page: undefined,
        role: undefined,
        search: undefined,
        status: undefined,
      }),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <Input
            aria-label="Search users"
            className="h-8 w-[180px] lg:w-[260px]"
            onChange={(event) =>
              setDraftSearch({ base: urlSearch, value: event.target.value })
            }
            placeholder="Search name or email..."
            value={searchInput}
          />
          <Select
            onValueChange={(value) =>
              tableNavigate({
                replace: true,
                search: (prev) => ({
                  ...prev,
                  page: undefined,
                  status:
                    value === "__all__" || !isUserStatus(value)
                      ? undefined
                      : value,
                }),
              })
            }
            value={search.status ?? "__all__"}
          >
            <SelectTrigger
              aria-label="Filter by status"
              className="h-8 w-[135px] text-xs"
            >
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All statuses</SelectItem>
              {USER_STATUS_VALUES.map((status) => (
                <SelectItem key={status} value={status}>
                  {USER_STATUS_CONFIG[status].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            onValueChange={(value) =>
              tableNavigate({
                replace: true,
                search: (prev) => ({
                  ...prev,
                  page: undefined,
                  role: value === "__all__" ? undefined : value,
                }),
              })
            }
            value={search.role ?? "__all__"}
          >
            <SelectTrigger
              aria-label="Filter by role"
              className="h-8 w-[135px] text-xs"
            >
              <SelectValue placeholder="All roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All roles</SelectItem>
              {roleOptions.map((role) => (
                <SelectItem key={role.slug} value={role.slug}>
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasFilters ? (
            <Button
              className="h-8 px-2 lg:px-3"
              onClick={resetFilters}
              variant="ghost"
            >
              Reset
              <X className="ms-1 size-4" />
            </Button>
          ) : null}
        </div>
        <DataTableViewOptions table={table} />
      </div>

      <DataTable
        columns={usersColumns}
        data={data?.data ?? []}
        emptyMessage="No users found."
        isError={isError}
        isLoading={isLoading}
        table={table}
      />
      <DataTablePagination table={table} />
    </div>
  );
};
