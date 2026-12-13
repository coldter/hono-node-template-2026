import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
} from "@tanstack/react-router";
import { lazy, Suspense } from "react";

import { ThemeProvider } from "@/context/theme-provider";
import type { Session } from "@/lib/auth-client";
import { brand } from "@/lib/brand";
import { initErrorReporting } from "@/lib/report-error";
import AppError from "@/modules/common/app-error";
import { DownAlert } from "@/modules/common/down-alert";
import { FullPageLoadingState } from "@/modules/common/full-page-loading-state";
import { Toaster } from "@/modules/ui/sonner";

import "../index.css";

interface RouterAppContext {
  queryClient: QueryClient;
  session: Session | null;
}

initErrorReporting();

const Devtools = import.meta.env.DEV
  ? lazy(async () => {
      const [{ ReactQueryDevtools }, { TanStackRouterDevtools }] =
        await Promise.all([
          import("@tanstack/react-query-devtools"),
          import("@tanstack/react-router-devtools"),
        ]);

      return {
        default: () => (
          <>
            <ReactQueryDevtools initialIsOpen={false} />
            <TanStackRouterDevtools position="bottom-left" />
          </>
        ),
      };
    })
  : () => null;

const LazyNotFoundError = lazy(async () => {
  const { NotFoundError } = await import("@/modules/errors/not-found-error");

  return { default: NotFoundError };
});

const NotFoundComponent = () => (
  <Suspense fallback={<FullPageLoadingState />}>
    <LazyNotFoundError />
  </Suspense>
);

const RootComponent = () => (
  <>
    <HeadContent />
    <ThemeProvider>
      <div className="flex min-h-svh flex-col">
        <Outlet />
      </div>
      <Toaster richColors />
      <DownAlert />
    </ThemeProvider>
    <Suspense fallback={null}>
      <Devtools />
    </Suspense>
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
  notFoundComponent: NotFoundComponent,
});
