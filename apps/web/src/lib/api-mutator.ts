import { ApiError } from "@/lib/api";

const baseUrl = (
  import.meta.env.VITE_SERVER_URL || "http://localhost:3000"
).replace(/\/+$/u, "");

export const customFetch = async <T>(
  url: string,
  options?: RequestInit
): Promise<T> => {
  const targetUrl = /^https?:\/\//u.test(url) ? url : `${baseUrl}${url}`;
  const response = await fetch(targetUrl, {
    credentials: "include",
    ...options,
  });

  if (!response.ok) {
    let json: unknown;

    try {
      json = await response.json();
    } catch (error) {
      throw ApiError.fromResponse(
        response,
        undefined,
        error instanceof Error ? error : undefined
      );
    }

    throw ApiError.fromResponse(response, json);
  }

  if (
    response.status === 204 ||
    response.status === 205 ||
    response.status === 304
  ) {
    return undefined as T;
  }

  const text = await response.text();

  if (!text) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("json")) {
    return JSON.parse(text) as T;
  }

  return text as T;
};

export type ErrorType<TError = unknown> = ApiError & {
  readonly _error?: TError;
};
export type BodyType<TBody> = TBody;
