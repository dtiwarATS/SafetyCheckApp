export const DEFAULT_HTTP_TIMEOUT_MS = 15_000;

/** fetch with a timeout — a hung API must never leave SOS / alert UI waiting forever. */
export function apiFetch(
  input: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_HTTP_TIMEOUT_MS,
): Promise<Response> {
  return fetch(input, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(timeoutMs),
  });
}

/** JSON body, or null for an empty / HTML error page (so callers report the status instead). */
export async function readJsonSafe<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
