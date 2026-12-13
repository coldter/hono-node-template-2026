import {
  MutationCache,
  onlineManager,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";

import { handleGlobalError, handleGlobalSuccess } from "./on-error";
import { sessionQueryOptions } from "./session-query";

const syncOnlineStatus = () => {
  onlineManager.setOnline(navigator.onLine);
};

if (typeof window !== "undefined") {
  window.addEventListener("online", syncOnlineStatus);
  window.addEventListener("offline", syncOnlineStatus);
  syncOnlineStatus();
}

export const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    mutations: {
      retry: false,
    },
    queries: {
      gcTime: 0,
      refetchOnMount: true,
      refetchOnReconnect: false,
      refetchOnWindowFocus: false,
      retry: false,
      staleTime: 0,
    },
  },
  mutationCache: new MutationCache({
    onError: async (error, _variables, _context, mutation) => {
      const hasSession = Boolean(
        queryClient.getQueryData(sessionQueryOptions.queryKey)
      );

      if (
        await handleGlobalError(error, {
          hasLocalErrorHandler: Boolean(mutation.options.onError),
          hasSession,
        })
      ) {
        queryClient.clear();
      }
    },
    onSuccess: handleGlobalSuccess,
  }),
  queryCache: new QueryCache({
    onError: async (error, query) => {
      const hasSession = Boolean(
        queryClient.getQueryData(sessionQueryOptions.queryKey)
      );

      if (
        await handleGlobalError(error, {
          hasSession,
          isSessionQuery: query.queryKey[0] === sessionQueryOptions.queryKey[0],
        })
      ) {
        queryClient.clear();
      }
    },
    onSuccess: handleGlobalSuccess,
  }),
});
