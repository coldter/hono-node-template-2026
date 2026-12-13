import { Link } from "@tanstack/react-router";

import { Logo } from "@/assets/logo";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/modules/ui/sidebar";

export const AppTitle = () => {
  const { setOpenMobile, state } = useSidebar();
  const isCollapsed = state === "collapsed";

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          asChild
          className="gap-0 py-0 hover:bg-transparent active:bg-transparent"
          size="lg"
          tooltip={brand.appName}
        >
          <Link
            className="flex w-full items-center text-start"
            onClick={() => setOpenMobile(false)}
            to="/dashboard"
          >
            <Logo
              className={cn(
                "size-6 shrink-0",
                isCollapsed ? "mx-auto" : "mr-2"
              )}
            />
            {!isCollapsed && (
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold">
                  {brand.appName}
                </span>
                <span className="text-muted-foreground truncate text-xs">
                  {brand.companyName}
                </span>
              </div>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
};
