import { functionalUpdate } from "@tanstack/react-table";
import type {
  OnChangeFn,
  PaginationState,
  SortingState,
} from "@tanstack/react-table";
import { useMemo } from "react";
import * as z from "zod/mini";

type SearchParamValue =
  | readonly string[]
  | boolean
  | number
  | string
  | undefined;

type SearchRecord = Record<string, SearchParamValue>;

type SearchPatch = Partial<SearchRecord>;

export type NavigateFn = (opts: {
  search: true | SearchPatch | ((prev: SearchRecord) => SearchPatch);
  replace?: boolean;
}) => void;

type RouteNavigate<TSearch extends SearchRecord> = (opts: {
  replace?: boolean;
  search: true | ((prev: TSearch) => TSearch);
}) => Promise<void>;

export const createTableNavigate =
  <TSearch extends SearchRecord>(
    routeNavigate: RouteNavigate<TSearch>
  ): NavigateFn =>
  ({ search: searchUpdate, replace }) => {
    if (searchUpdate === true) {
      void routeNavigate({ replace, search: true });

      return;
    }

    void routeNavigate({
      replace,
      search: (prev) => ({
        ...prev,
        ...functionalUpdate(searchUpdate, prev),
      }),
    });
  };

interface PaginationOptions {
  pageKey?: string;
  pageSizeKey?: string;
  defaultPage?: number;
  defaultPageSize?: number;
}

interface SortingOptions {
  sortKey?: string;
  orderKey?: string;
  defaultSort?: string;
  defaultOrder?: "asc" | "desc";
}

interface UseTableUrlStateParams {
  search: SearchRecord;
  navigate: NavigateFn;
  pagination?: PaginationOptions;
  sorting?: SortingOptions;
}

interface UseTableUrlStateReturn {
  pagination: PaginationState;
  onPaginationChange: OnChangeFn<PaginationState>;
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
  ensurePageInRange: (
    pageCount: number,
    opts?: { resetTo?: "first" | "last" }
  ) => void;
}

const numberParamSchema = z.number();
const stringParamSchema = z.string();

const readNumberParam = (
  search: SearchRecord,
  key: string
): number | undefined => {
  const parsed = numberParamSchema.safeParse(search[key]);

  return parsed.success ? parsed.data : undefined;
};

const readStringParam = (
  search: SearchRecord,
  key: string
): string | undefined => {
  const parsed = stringParamSchema.safeParse(search[key]);

  return parsed.success ? parsed.data : undefined;
};

export const useTableUrlState = (
  params: UseTableUrlStateParams
): UseTableUrlStateReturn => {
  const { navigate, search } = params;
  const defaultPage = params.pagination?.defaultPage ?? 1;
  const defaultPageSize = params.pagination?.defaultPageSize ?? 10;
  const pageKey = params.pagination?.pageKey ?? "page";
  const pageSizeKey = params.pagination?.pageSizeKey ?? "pageSize";
  const defaultOrder = params.sorting?.defaultOrder ?? "desc";
  const defaultSort = params.sorting?.defaultSort;
  const orderKey = params.sorting?.orderKey ?? "order";
  const sortKey = params.sorting?.sortKey ?? "sort";

  const pagination: PaginationState = useMemo(() => {
    const pageNum = readNumberParam(search, pageKey) ?? defaultPage;
    const pageSizeNum = readNumberParam(search, pageSizeKey) ?? defaultPageSize;

    return { pageIndex: Math.max(0, pageNum - 1), pageSize: pageSizeNum };
  }, [search, pageKey, pageSizeKey, defaultPage, defaultPageSize]);

  const sorting: SortingState = useMemo(() => {
    const id = readStringParam(search, sortKey) ?? defaultSort;
    const rawOrder = readStringParam(search, orderKey);
    const desc = rawOrder === "desc" || (!rawOrder && defaultOrder === "desc");

    return id ? [{ desc, id }] : [];
  }, [search, sortKey, orderKey, defaultSort, defaultOrder]);

  const onPaginationChange: OnChangeFn<PaginationState> = (updater) => {
    const next = functionalUpdate(updater, pagination);
    const nextPage = next.pageIndex + 1;
    const nextPageSize = next.pageSize;

    navigate({
      search: (prev) => ({
        ...prev,
        [pageKey]: nextPage <= defaultPage ? undefined : nextPage,
        [pageSizeKey]:
          nextPageSize === defaultPageSize ? undefined : nextPageSize,
      }),
    });
  };

  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = functionalUpdate(updater, sorting);
    const [first] = next;

    let nextOrder: "asc" | "desc" | undefined;

    if (first) {
      if (first.desc === (defaultOrder === "desc")) {
        nextOrder = undefined;
      } else {
        nextOrder = first.desc ? "desc" : "asc";
      }
    }

    navigate({
      search: (prev) => ({
        ...prev,
        [pageKey]: undefined,
        [sortKey]: first?.id === defaultSort ? undefined : first?.id,
        [orderKey]: nextOrder,
      }),
    });
  };

  const ensurePageInRange = (
    pageCount: number,
    opts?: { resetTo?: "first" | "last" }
  ) => {
    const pageNum = readNumberParam(search, pageKey) ?? defaultPage;

    if (pageCount > 0 && pageNum > pageCount) {
      navigate({
        replace: true,
        search: (prev) => ({
          ...prev,
          [pageKey]: opts?.resetTo === "last" ? pageCount : undefined,
        }),
      });
    }
  };

  return {
    ensurePageInRange,
    onPaginationChange,
    onSortingChange,
    pagination,
    sorting,
  };
};
