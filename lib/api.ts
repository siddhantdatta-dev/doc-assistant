/** Calls one of this app's own API routes and turns failures into readable errors. */
export async function requestJson<T>(
  url: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const { json, ...rest } = init ?? {};
  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      ...(json !== undefined && {
        method: rest.method ?? "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(json),
      }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Couldn't reach the app's server. Is it still running?");
  }

  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      (data as { error?: string }).error ?? "Something went wrong. Try again.",
    );
  }
  return data as T;
}
