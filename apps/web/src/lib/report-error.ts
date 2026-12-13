interface ErrorContext {
  source: "router-error-boundary" | "unhandledrejection" | "window.error";
}

const normalizeReportableError = (input: unknown): Error | string => {
  if (input instanceof Error || typeof input === "string") {
    return input;
  }

  try {
    return String(input);
  } catch {
    return "Unknown error";
  }
};

export const reportError = (error: unknown, context?: ErrorContext): void => {
  console.error(
    "[report-error]",
    normalizeReportableError(error),
    context ?? {}
  );
};

let initialized = false;

export const initErrorReporting = (): void => {
  if (initialized) {
    return;
  }

  initialized = true;

  window.addEventListener("error", (event) => {
    reportError(event.error ?? event.message, { source: "window.error" });
  });

  window.addEventListener("unhandledrejection", (event) => {
    reportError(event.reason, { source: "unhandledrejection" });
  });
};
