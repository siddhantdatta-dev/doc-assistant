import { fail, handleError } from "@/lib/server/http";
import { embedTexts } from "@/lib/server/ollama";
import { EMBED_BATCH, PASSAGE_CHARS } from "@/lib/search";

/** Turns texts into vectors so lecture passages can be matched by meaning. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const texts: unknown = body?.texts;
  if (
    !Array.isArray(texts) ||
    texts.length === 0 ||
    texts.length > EMBED_BATCH ||
    !texts.every((t) => typeof t === "string" && t.length <= PASSAGE_CHARS + 800)
  ) {
    return fail("The request was not valid.", 400);
  }

  try {
    return Response.json({ embeddings: await embedTexts(texts, request.signal) });
  } catch (error) {
    return handleError(error);
  }
}
