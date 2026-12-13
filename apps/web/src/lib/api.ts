interface ApiErrorBody {
  error: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parseApiErrorBody = (body: unknown): ApiErrorBody | null => {
  if (!isRecord(body) || !isRecord(body.error)) {
    return null;
  }

  return {
    error: {
      code: typeof body.error.code === "string" ? body.error.code : undefined,
      details: body.error.details,
      message:
        typeof body.error.message === "string" ? body.error.message : undefined,
    },
  };
};

export class ApiError extends Error {
  error: ApiErrorBody["error"];
  status: number;

  constructor(body: ApiErrorBody, status?: number, cause?: unknown) {
    super(
      body.error?.message ?? "Request failed",
      cause ? { cause } : undefined
    );
    this.name = "ApiError";
    this.error = body.error ?? { message: "Request failed" };
    this.status = status ?? 500;
  }

  static fromResponse<TBody>(
    res: Response,
    body: TBody,
    cause?: unknown
  ): ApiError {
    const errorBody: ApiErrorBody = parseApiErrorBody(body) ?? {
      error: { message: res.statusText || "Request failed" },
    };

    return new ApiError(errorBody, res.status, cause);
  }
}
