import path from "node:path";

import { createLock, readJson, writeJsonAtomic } from "@/lib/server/fsutil";
import { DATA_DIR } from "@/lib/server/paths";
import { listLectures } from "@/lib/server/store";

/**
 * A course exists once it has been created, even before any lecture is added.
 * Courses that only appear in saved lectures (from older versions) count too.
 */
interface Registry {
  courses: string[];
  last: string | null;
}

const FILE = path.join(DATA_DIR, "courses.json");
const locked = createLock();

export const COURSE_NAME_MAX = 80;

export function cleanCourseName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  return name && name.length <= COURSE_NAME_MAX && !/[\u0000-\u001f]/.test(name) ? name : null;
}

async function everyCourse(registry: Registry): Promise<string[]> {
  const fromLectures = (await listLectures()).map((l) => l.course);
  return [...new Set([...registry.courses, ...fromLectures])].sort((a, b) => a.localeCompare(b));
}

const read = async (): Promise<Registry> =>
  (await readJson<Registry>(FILE)) ?? { courses: [], last: null };

export async function listCourses(): Promise<{ courses: string[]; last: string | null }> {
  const registry = await read();
  const courses = await everyCourse(registry);
  return { courses, last: registry.last && courses.includes(registry.last) ? registry.last : null };
}

/** Creates a course, or returns the existing one if the name matches ignoring case. */
export function addCourse(name: string): Promise<string> {
  return locked(async () => {
    const registry = await read();
    const existing = (await everyCourse(registry)).find((c) => c.toLowerCase() === name.toLowerCase());
    if (existing) return existing;
    registry.courses.push(name);
    await writeJsonAtomic(FILE, registry);
    return name;
  });
}

export function setLastCourse(last: string | null): Promise<void> {
  return locked(async () => {
    const registry = await read();
    registry.last = last;
    await writeJsonAtomic(FILE, registry);
  });
}

export function removeCourse(name: string): Promise<void> {
  return locked(async () => {
    const registry = await read();
    registry.courses = registry.courses.filter((c) => c !== name);
    if (registry.last === name) registry.last = null;
    await writeJsonAtomic(FILE, registry);
  });
}
