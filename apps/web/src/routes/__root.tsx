import type { QueryClient } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

import { ThemeProvider } from "@/context/theme-provider";
import type { Session } from "@/lib/auth-client";
import { brand } from "@/lib/brand";
import { initErrorReporting } from "@/lib/report-error";
import AppError from "@/modules/common/app-error";
import { DownAlert } from "@/modules/common/down-alert";
import { NotFoundError } from "@/modules/errors/not-found-error";
import { Toaster } from "@/modules/ui/sonner";
import { TooltipProvider } from "@/modules/ui/tooltip";

import "../index.css";

interface RouterAppContext {
  queryClient: QueryClient;
  session: Session | null;
}

initErrorReporting();

const RootComponent = () => (
  <>
    <HeadContent />
    <ThemeProvider>
      <TooltipProvider delayDuration={0}>
        <div className="flex min-h-svh flex-col">
          <Outlet />
        </div>
        <Toaster richColors />
        <DownAlert />
      </TooltipProvider>
    </ThemeProvider>
    <ReactQueryDevtools initialIsOpen={false} />
    <TanStackRouterDevtools position="bottom-left" />
  </>
);

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  errorComponent: AppError,
  head: () => ({
    links: [
      {
        href: "/favicon.ico",
        rel: "icon",
      },
    ],
    meta: [
      {
        title: brand.appName,
      },
      {
        content: "Web application",
        name: "description",
      },
      {
        charSet: "utf-8",
      },
      {
        content: "width=device-width, initial-scale=1",
        name: "viewport",
      },
      {
        content: "#ffffff",
        name: "theme-color",
      },
    ],
  }),
  notFoundComponent: NotFoundError,
});
