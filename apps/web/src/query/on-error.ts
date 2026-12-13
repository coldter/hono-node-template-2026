import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { useAlertStore } from "@/store/alert";

const FALLBACK_MESSAGES = new Map<number, string>([
  [400, "Bad request. Please check your input."],
  [401, "Your session has expired. Please sign in again."],
  [403, "You do not have permission to perform this action."],
  [404, "The requested resource was not found."],
  [429, "Too many requests. Please slow down."],
  [500, "An internal server error occurred."],
  [502, "Server is temporarily unavailable."],
  [503, "Service is under maintenance."],
  [504, "Request timed out. Please try again."],
]);

interface ErrorDetails {
  error?: {
    message?: string;
  };
  message?: string;
  status?: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parseErrorDetails = (error: unknown): ErrorDetails => {
  if (!isRecord(error)) {
    return {};
  }

  const nestedError = isRecord(error.error)
    ? {
        message:
          typeof error.error.message === "string"
            ? error.error.message
            : undefined,
      }
    : undefined;

  return {
    error: nestedError,
    message: typeof error.message === "string" ? error.message : undefined,
    status: typeof error.status === "number" ? error.status : undefined,
  };
};

interface GlobalErrorOptions {
  hasLocalErrorHandler?: boolean;
  hasSession?: boolean;
  isSessionQuery?: boolean;
}

const fallbackMessage = (status: number): string =>
  FALLBACK_MESSAGES.get(status) ?? "An unexpected error occurred";

const getErrorMessage = (details: ErrorDetails): string => {
  if (details.error?.message) {
    return details.error.message;
  }

  if (details.message && details.message !== "Error") {
    return details.message;
  }

  return fallbackMessage(details.status ?? 0);
};

let authErrorInFlight = false;

const handleAuthError = async (hasSession: boolean): Promise<boolean> => {
  if (!hasSession || authErrorInFlight) {
    return false;
  }

  authErrorInFlight = true;

  try {
    useAlertStore.getState().setDownAlert("auth_expired");

    try {
      await authClient.signOut();
    } catch (error) {
      console.error("Sign out failed while handling an auth error:", error);
    }

    toast.error("Session expired", {
      description: "Please sign in again to continue.",
    });

    if (!window.location.pathname.startsWith("/login")) {
      const currentPath = window.location.pathname + window.location.search;

      const redirectUrl =
        currentPath && currentPath !== "/"
          ? `/login?redirect=${encodeURIComponent(currentPath)}`
          : "/login";

      window.location.href = redirectUrl;
    }

    return true;
  } finally {
    authErrorInFlight = false;
  }
};

export const handleGlobalError = (
  error: Error,
  options: GlobalErrorOptions = {}
): Promise<boolean> => {
  console.error("Global query/mutation error:", error);

  const details = parseErrorDetails(error);
  const statusCode = details.status ?? 0;

  if (options.isSessionQuery) {
    useAlertStore.getState().setDownAlert("auth_unavailable");

    return Promise.resolve(false);
  }

  switch (statusCode) {
    case 502:
    case 503: {
      useAlertStore.getState().setDownAlert("maintenance");
      toast.error("Maintenance", {
        description: "The service is temporarily unavailable.",
      });

      return Promise.resolve(false);
    }

    case 504: {
      toast.error("Request Timed Out", {
        description: fallbackMessage(504),
      });

      return Promise.resolve(false);
    }

    case 500: {
      if (!options.hasLocalErrorHandler) {
        toast.error("Server Error", {
          description: getErrorMessage(details),
        });
      }

      return Promise.resolve(false);
    }

    case 401: {
      return handleAuthError(options.hasSession ?? false);
    }

    case 403: {
      useAlertStore.getState().setDownAlert("forbidden");

      if (!options.hasLocalErrorHandler) {
        toast.error("Access Denied", {
          description: getErrorMessage(details),
        });
      }

      return Promise.resolve(false);
    }

    default: {
      if (statusCode >= 400 && !options.hasLocalErrorHandler) {
        toast.error("Error", {
          description: getErrorMessage(details),
        });
      }
    }
  }

  return Promise.resolve(false);
};

export const handleGlobalSuccess = (): void => {
  const { downAlert, clearDownAlert } = useAlertStore.getState();

  if (
    downAlert &&
    ["maintenance", "offline", "auth_unavailable"].includes(downAlert)
  ) {
    clearDownAlert();
  }
};
