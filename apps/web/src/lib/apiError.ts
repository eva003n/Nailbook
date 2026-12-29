interface ApiErrorBody {
  code?: string;
  message?: string;
  details?: unknown;
}

function apiErrorBody(error: unknown): ApiErrorBody | undefined {
  return (error as { response?: { data?: { error?: ApiErrorBody } } } | null)?.response?.data?.error;
}

/** The API's own message, which is written for people, or a fallback. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const message = apiErrorBody(error)?.message;
  return typeof message === "string" && message ? message : fallback;
}

export function apiErrorCode(error: unknown): string | undefined {
  return apiErrorBody(error)?.code;
}

export function apiErrorDetails(error: unknown): unknown {
  return apiErrorBody(error)?.details;
}
