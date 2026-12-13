import { authClient } from "@/lib/auth-client";
import { queryClient } from "@/query/query-client";
import { sessionQueryOptions } from "@/query/session-query";
import { useAlertStore } from "@/store/alert";

export const clearSession = () => {
  queryClient.clear();
};

const resetSessionQuery = () => {
  queryClient.removeQueries({ queryKey: sessionQueryOptions.queryKey });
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

  resetSessionQuery();
  useAlertStore.getState().clearDownAlert();
  await onAfterSignOut();
  queryClient.clear();

  return true;
};
