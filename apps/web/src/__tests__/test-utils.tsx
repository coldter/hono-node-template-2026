import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { RenderOptions } from "@testing-library/react";
import type * as React from "react";

export const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      mutations: {
        retry: false,
      },
      queries: {
        gcTime: 0,
        retry: false,
        staleTime: 0,
      },
    },
  });

interface TestProviderProps {
  children: React.ReactNode;
  queryClient?: QueryClient;
}

const AllProviders = ({ children, queryClient }: TestProviderProps) => (
  <QueryClientProvider client={queryClient ?? createTestQueryClient()}>
    {children}
  </QueryClientProvider>
);

type TestRenderOptions = Omit<RenderOptions, "wrapper"> & {
  queryClient?: QueryClient;
};

const customRender = (ui: React.ReactElement, options?: TestRenderOptions) => {
  const { queryClient, ...renderOptions } = options ?? {};

  return render(ui, {
    wrapper: ({ children }: TestProviderProps) => (
      <AllProviders queryClient={queryClient}>{children}</AllProviders>
    ),
    ...renderOptions,
  });
};

export * from "@testing-library/react";

export { customRender as render };
