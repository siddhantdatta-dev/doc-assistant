import { ServiceError } from "@/lib/server/ollama";

export function fail(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

/** Turns a thrown error into a response without leaking internals. */
export function handleError(error: unknown) {
  if (error instanceof ServiceError) return fail(error.message, error.status);
  console.error(error);
  return fail("Something went wrong on the server. See the terminal for details.", 500);
}
