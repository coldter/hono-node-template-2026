import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/inter/wght-italic.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import AppError from "@/modules/common/app-error";
import { FullPageLoadingState } from "@/modules/common/full-page-loading-state";
import { queryClient } from "@/query/query-client";

import { routeTree } from "./routeTree.gen";

const router = createRouter({
  context: {
    queryClient,
    session: null,
  },
  defaultErrorComponent: AppError,
  defaultGcTime: 0,
  defaultHashScrollIntoView: { behavior: "smooth" },
  defaultPendingComponent: () => <FullPageLoadingState />,
  defaultPendingMinMs: 0,
  defaultPreload: false,
  defaultPreloadGcTime: 0,
  defaultPreloadStaleTime: 0,
  defaultStaleTime: 0,
  routeTree,
  scrollRestoration: true,
  scrollRestorationBehavior: "smooth",
});

const rootElement = document.querySelector("#app");

if (!rootElement) {
  throw new Error("Root element not found");
}

if (!rootElement.innerHTML) {
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>
  );
}

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
