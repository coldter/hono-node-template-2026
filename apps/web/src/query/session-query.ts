import { queryOptions } from "@tanstack/react-query";

import { ApiError } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { Session } from "@/lib/auth-client";

export const sessionQueryOptions = queryOptions({
  gcTime: 5 * 60_000,
  queryFn: async (): Promise<Session | null> => {
    const { data, error } = await authClient.getSession();

    if (error) {
      const status = typeof error.status === "number" ? error.status : 500;

      if (status === 401 || status === 403) {
        return null;
      }

      throw new ApiError(
        { error: { message: error.message || "Authentication unavailable" } },
        status
      );
    }

    return data ?? null;
  },
  queryKey: ["session"] as const,
  staleTime: 60_000,
});
