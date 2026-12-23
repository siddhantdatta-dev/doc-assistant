import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { DATA_DIR } from "@/lib/server/paths";
import type { LectureMeta } from "@/lib/types";
import type { Passage } from "@/lib/search";

/**
 * Lectures live in data/lectures/<id>/ as two JSON files:
 *   meta.json  what the library list shows (cheap to read)
 *   index.json the passages and their search vectors
 */
const ROOT = path.join(DATA_DIR, "lectures");
const ID_PATTERN = /^[0-9a-f-]{36}$/;

export class ConflictError extends Error {}

interface StoredMeta extends LectureMeta {
  model: string;
}

interface StoredIndex {
  passages: Passage[];
  vectors: number[][];
}

export async function listLectures(): Promise<StoredMeta[]> {
  let ids: string[];
  try {
    ids = await fs.readdir(ROOT);
  } catch {
    return []; // Nothing has been saved yet.
  }

  const lectures: StoredMeta[] = [];
  for (const id of ids.filter((name) => ID_PATTERN.test(name))) {
    try {
      lectures.push(
        JSON.parse(await fs.readFile(path.join(ROOT, id, "meta.json"), "utf8")),
      );
    } catch (error) {
      console.error(`Skipping unreadable lecture ${id}`, error);
    }
  }
  return lectures.sort((a, b) => a.addedAt.localeCompare(b.addedAt));
}

export async function saveLecture(input: {
  course: string;
  title: string;
  model: string;
  passages: Passage[];
  vectors: number[][];
}): Promise<LectureMeta> {
  const existing = await listLectures();
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  if (existing.some((l) => same(l.course, input.course) && same(l.title, input.title))) {
    throw new ConflictError(
      `“${input.title}” is already in ${input.course}. Delete it first to replace it.`,
    );
  }

  const meta: StoredMeta = {
    id: randomUUID(),
    course: input.course,
    title: input.title,
    addedAt: new Date().toISOString(),
    model: input.model,
  };
  // Rounding keeps the files much smaller with no visible effect on search.
  const index: StoredIndex = {
    passages: input.passages,
    vectors: input.vectors.map((v) => v.map((n) => Math.round(n * 1e4) / 1e4)),
  };

  // Write into a temporary folder first so a crash never leaves half a lecture.
  const finalDir = path.join(ROOT, meta.id);
  const tempDir = `${finalDir}.tmp`;
  await fs.mkdir(tempDir, { recursive: true });
  await fs.writeFile(path.join(tempDir, "index.json"), JSON.stringify(index));
  await fs.writeFile(path.join(tempDir, "meta.json"), JSON.stringify(meta));
  await fs.rename(tempDir, finalDir);

  return meta;
}

export async function deleteLecture(id: string): Promise<boolean> {
  if (!ID_PATTERN.test(id)) return false;
  const dir = path.join(ROOT, id);
  try {
    await fs.access(dir);
  } catch {
    return false;
  }
  await fs.rm(dir, { recursive: true });
  return true;
}

export async function loadIndex(id: string): Promise<StoredIndex> {
  return JSON.parse(await fs.readFile(path.join(ROOT, id, "index.json"), "utf8"));
}
