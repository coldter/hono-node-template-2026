import type { AppUntargetedPermission } from "@repo/shared/authorization";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, Laptop, Moon, Sun } from "lucide-react";
import React, { useMemo } from "react";

import { useSearchBar } from "@/context/search-context";
import { useTheme } from "@/context/theme-provider";
import { useAuthorization } from "@/hooks/use-authorization";
import { sidebarData } from "@/modules/layout/data/sidebar-data";
import type { NavItem } from "@/modules/layout/types";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/modules/ui/command";
import { ScrollArea } from "@/modules/ui/scroll-area";

export const CommandMenu = () => {
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const { open, setOpen } = useSearchBar();
  const { can } = useAuthorization();

  const visibleGroups = useMemo(() => {
    const hasAccess = (
      permission: AppUntargetedPermission | null | undefined
    ): boolean =>
      permission === null || permission === undefined || can(permission);

    return sidebarData.navGroups
      .map((group) => ({
        ...group,
        items: group.items.flatMap<NavItem>((item) => {
          if (!hasAccess(item.permission)) {
            return [];
          }

          if (item.items) {
            const subItems = item.items.filter((sub) =>
              hasAccess(sub.permission)
            );

            return subItems.length > 0 ? [{ ...item, items: subItems }] : [];
          }

          return [item];
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [can]);

  const runCommand = React.useCallback(
    (command: () => void) => {
      setOpen(false);
      command();
    },
    [setOpen]
  );

  return (
    <CommandDialog modal onOpenChange={setOpen} open={open}>
      <CommandInput placeholder="Type a command or search..." />
      <CommandList>
        <ScrollArea className="h-72 pe-1" type="hover">
          <CommandEmpty>No results found.</CommandEmpty>
          {visibleGroups.map((group) => (
            <CommandGroup heading={group.title} key={group.title}>
              {group.items.map((navItem) => {
                if (navItem.url) {
                  return (
                    <CommandItem
                      key={`${group.title}-${navItem.url}-${navItem.title}`}
                      onSelect={() => {
                        runCommand(() => navigate({ to: navItem.url }));
                      }}
                      value={navItem.title}
                    >
                      <div className="flex size-4 items-center justify-center">
                        <ArrowRight className="text-muted-foreground/80 size-2" />
                      </div>
                      {navItem.title}
                    </CommandItem>
                  );
                }

                return navItem.items?.map((subItem) => (
                  <CommandItem
                    key={`${group.title}-${navItem.title}-${subItem.url}`}
                    onSelect={() => {
                      runCommand(() => navigate({ to: subItem.url }));
                    }}
                    value={`${navItem.title} ${subItem.title}`}
                  >
                    <div className="flex size-4 items-center justify-center">
                      <ArrowRight className="text-muted-foreground/80 size-2" />
                    </div>
                    {navItem.title} <ChevronRight /> {subItem.title}
                  </CommandItem>
                ));
              })}
            </CommandGroup>
          ))}
          <CommandSeparator />
          <CommandGroup heading="Theme">
            <CommandItem onSelect={() => runCommand(() => setTheme("light"))}>
              <Sun /> <span>Light</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme("dark"))}>
              <Moon className="scale-90" />
              <span>Dark</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme("system"))}>
              <Laptop />
              <span>System</span>
            </CommandItem>
          </CommandGroup>
        </ScrollArea>
      </CommandList>
    </CommandDialog>
  );
};
