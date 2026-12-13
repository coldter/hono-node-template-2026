import { Outlet } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { SearchProvider } from "@/context/search-provider";
import { cn } from "@/lib/utils";
import { ProfileDropdown } from "@/modules/common/profile-dropdown";
import { Search } from "@/modules/common/search";
import { SkipToMain } from "@/modules/common/skip-to-main";
import { ThemeSwitch } from "@/modules/common/theme-switch";
import { AppSidebar } from "@/modules/layout/app-sidebar";
import { Header } from "@/modules/layout/header";
import { SidebarInset, SidebarProvider } from "@/modules/ui/sidebar";
import { TooltipProvider } from "@/modules/ui/tooltip";

const SIDEBAR_STORAGE_KEY = "app-sidebar-open";

const readSidebarOpen = (): boolean => {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
};

interface AuthenticatedLayoutProps {
  children?: React.ReactNode;
}

export const AuthenticatedLayout = ({ children }: AuthenticatedLayoutProps) => {
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarOpen);

  const handleOpenChange = useCallback((open: boolean) => {
    setSidebarOpen(open);

    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(open));
    } catch {
      // Ignore storage access errors in restricted environments.
    }
  }, []);

  return (
    <SearchProvider>
      <TooltipProvider delayDuration={0}>
        <SidebarProvider onOpenChange={handleOpenChange} open={sidebarOpen}>
          <SkipToMain />
          <AppSidebar />
          <SidebarInset
            className={cn(
              "@container/content",
              "has-data-[layout=fixed]:h-svh",
              "peer-data-[variant=inset]:has-data-[layout=fixed]:h-[calc(100svh-(var(--spacing)*4))]"
            )}
          >
            <Header fixed>
              <Search />
              <div className="ms-auto flex items-center space-x-4">
                <ThemeSwitch />
                <ProfileDropdown />
              </div>
            </Header>
            {children ?? <Outlet />}
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </SearchProvider>
  );
};
