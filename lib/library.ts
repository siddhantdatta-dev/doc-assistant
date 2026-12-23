import { requestJson } from "@/lib/api";
import { extractPassages } from "@/lib/extract";
import { findFileProblem } from "@/lib/files";
import { EMBED_BATCH } from "@/lib/search";
import type { LectureMeta } from "@/lib/types";

export async function fetchLibrary(): Promise<LectureMeta[]> {
  const data = await requestJson<{ lectures: LectureMeta[] }>("/api/library", {
    cache: "no-store",
  });
  return data.lectures;
}

export async function deleteLecture(id: string): Promise<void> {
  await requestJson(`/api/library/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/**
 * Reads a file, indexes it for search and saves it to the library.
 * The lecture's title is the file name without its extension.
 */
export async function ingestFile(
  file: File,
  course: string,
  onProgress: (detail: string) => void,
): Promise<void> {
  const problem = await findFileProblem(file);
  if (problem) throw new Error(problem);

  const title = file.name.replace(/\.[^.]+$/, "");

  onProgress("Reading the file…");
  let passages;
  try {
    passages = await extractPassages(file, `${course} · ${title}`);
  } catch (error) {
    console.error(error);
    throw new Error("Couldn't read this file. It may be damaged or password-protected.");
  }
  if (passages.length === 0) {
    throw new Error("No text found. Scanned pages aren't supported.");
  }

  // These prefixes are what nomic-embed-text expects.
  const texts = passages.map((p) => `search_document: ${p.source}\n${p.text}`);
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    onProgress(`Indexing ${Math.min(i + EMBED_BATCH, texts.length)} of ${texts.length}…`);
    const batch = texts.slice(i, i + EMBED_BATCH);
    const { embeddings } = await requestJson<{ embeddings: number[][] }>(
      "/api/embed",
      { json: { texts: batch } },
    );
    if (embeddings?.length !== batch.length) {
      throw new Error("Indexing failed. Try again.");
    }
    vectors.push(...embeddings);
  }

  onProgress("Saving…");
  await requestJson("/api/library", { json: { course, title, passages, vectors } });
}

// ---- courses ----

export async function fetchCourses(): Promise<{ courses: string[]; last: string | null }> {
  return requestJson("/api/courses", { cache: "no-store" });
}

/** Creates a course on the server. Returns its name (an existing one if the names match). */
export async function createCourse(name: string): Promise<string> {
  const data = await requestJson<{ name: string }>("/api/courses", { json: { name } });
  return data.name;
}

/** Remembers the open course so a reload returns to it. Failure is harmless. */
export function rememberCourse(name: string | null): void {
  requestJson("/api/courses", { method: "PATCH", json: { last: name } }).catch(() => {});
}

export async function deleteCourse(name: string): Promise<void> {
  await requestJson(`/api/courses?name=${encodeURIComponent(name)}`, { method: "DELETE" });
}
