import { authClient } from "@/lib/auth-client";
import { queryClient } from "@/query/query-client";
import { sessionQueryOptions } from "@/query/session-query";
import { useAlertStore } from "@/store/alert";

export const clearSession = () => {
  queryClient.clear();
};

export const refreshSession = () => {
  queryClient.removeQueries({ queryKey: sessionQueryOptions.queryKey });

  return queryClient.fetchQuery(sessionQueryOptions);
};

export const sanitizeRedirectPath = (
  raw: string | undefined,
  fallback = "/dashboard"
): string => {
  if (!raw) {
    return fallback;
  }

  const trimmed = raw.trim();

  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.startsWith("/login") ||
    trimmed.startsWith("/signup")
  ) {
    return fallback;
  }

  return trimmed;
};

export const signOutAndReset = async (
  onAfterSignOut: () => Promise<void> | void
): Promise<boolean> => {
  const { error } = await authClient.signOut();

  if (error) {
    return false;
  }

  queryClient.setQueryData(sessionQueryOptions.queryKey, null);
  useAlertStore.getState().clearDownAlert();
  await onAfterSignOut();
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== sessionQueryOptions.queryKey[0],
  });

  return true;
};
