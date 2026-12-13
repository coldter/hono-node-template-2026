import { AUDIT_EVENT_KEYS, TARGET_TYPE_VALUES } from "@repo/shared/audit";
import type { TargetType } from "@repo/shared/audit";
import { X } from "lucide-react";

import type { NavigateFn } from "@/hooks/use-table-url-state";
import { cn } from "@/lib/utils";
import { Badge } from "@/modules/ui/badge";
import { Button } from "@/modules/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/modules/ui/select";
import { Separator } from "@/modules/ui/separator";
import type { AuditLogsSearch } from "@/routes/(protected)/audit-logs/index";

import {
  getEventBadgeDotClassName,
  getEventBadgeStyle,
  getEventDisplayName,
  getTargetTypeLabel,
} from "../event-utils";

interface AuditLogsFiltersProps {
  search: AuditLogsSearch;
  navigate: NavigateFn;
}

const VALID_TARGET_TYPE_SET: ReadonlySet<string> = new Set(TARGET_TYPE_VALUES);

const isValidTargetType = (value: string): value is TargetType =>
  VALID_TARGET_TYPE_SET.has(value);

const eventCategories = [
  {
    events: AUDIT_EVENT_KEYS.filter((e) => e.startsWith("auth.")),
    label: "Authentication",
  },
  {
    events: AUDIT_EVENT_KEYS.filter((e) => e.startsWith("user.")),
    label: "Users",
  },
  {
    events: AUDIT_EVENT_KEYS.filter((e) => e.startsWith("role.")),
    label: "Roles",
  },
];

export const AuditLogsFilters = ({
  search,
  navigate,
}: AuditLogsFiltersProps) => {
  const hasActiveFilters = Boolean(
    search.event || search.targetType || search.actorId
  );

  const updateFilter = (updates: Partial<AuditLogsSearch>) => {
    navigate({
      replace: true,
      search: (prev) => ({ ...prev, ...updates, page: 1 }),
    });
  };

  const clearFilters = () => {
    navigate({
      replace: true,
      search: (prev) => ({
        ...prev,
        actorId: undefined,
        event: undefined,
        page: 1,
        targetType: undefined,
      }),
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          onValueChange={(value) =>
            updateFilter({ event: value === "__all__" ? undefined : value })
          }
          value={search.event ?? "__all__"}
        >
          <SelectTrigger className="h-8 w-[180px] text-xs">
            <SelectValue placeholder="All events" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All events</SelectItem>
            {eventCategories.map((category) => (
              <SelectGroup key={category.label}>
                <SelectLabel className="text-muted-foreground px-2 py-1.5 text-[10px] font-semibold tracking-wider uppercase">
                  {category.label}
                </SelectLabel>
                {category.events.map((event) => (
                  <SelectItem key={event} value={event}>
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          getEventBadgeDotClassName(event)
                        )}
                      />
                      {getEventDisplayName(event)}
                    </span>
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>

        <Select
          onValueChange={(value) =>
            updateFilter({
              targetType:
                value === "__all__" || !isValidTargetType(value)
                  ? undefined
                  : value,
            })
          }
          value={search.targetType ?? "__all__"}
        >
          <SelectTrigger className="h-8 w-[140px] text-xs">
            <SelectValue placeholder="All targets" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All targets</SelectItem>
            {TARGET_TYPE_VALUES.map((type) => (
              <SelectItem key={type} value={type}>
                {getTargetTypeLabel(type)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <>
            <Separator className="h-4" orientation="vertical" />
            <Button
              className="h-8 px-2 text-xs"
              onClick={clearFilters}
              variant="ghost"
            >
              Reset
              <X className="ms-1 size-3" />
            </Button>
          </>
        )}
      </div>

      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground text-xs">Active filters:</span>
          {search.event && (
            <Badge
              className={cn(
                "gap-1 text-[11px]",
                getEventBadgeStyle(search.event).className
              )}
              variant="outline"
            >
              {getEventDisplayName(search.event)}
              <button
                className="hover:text-foreground ml-0.5 transition-colors"
                onClick={() => updateFilter({ event: undefined })}
                type="button"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
          {search.targetType && (
            <Badge className="gap-1 text-[11px]" variant="secondary">
              Target: {getTargetTypeLabel(search.targetType)}
              <button
                aria-label="Clear target filter"
                className="hover:text-foreground ml-0.5 transition-colors"
                onClick={() => updateFilter({ targetType: undefined })}
                type="button"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
          {search.actorId && (
            <Badge className="gap-1 font-mono text-[11px]" variant="secondary">
              Actor: {search.actorId}
              <button
                aria-label="Clear actor filter"
                className="hover:text-foreground ml-0.5 transition-colors"
                onClick={() => updateFilter({ actorId: undefined })}
                type="button"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
        </div>
      )}
    </div>
  );
};
