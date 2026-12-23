import { promises as fs } from "node:fs";
import path from "node:path";

/** Writes to a temporary file first, so a crash never leaves a half-written file. */
export async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temp, JSON.stringify(data));
  await fs.rename(temp, file);
}

/** Returns null if the file doesn't exist. A damaged file is set aside, not deleted. */
export async function readJson<T>(file: string): Promise<T | null> {
  let text: string;
  try {
    text = await fs.readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    console.error(`${file} is damaged. Moving it aside and starting fresh.`);
    await fs.rename(file, `${file}.damaged-${Date.now()}`).catch(() => {});
    return null;
  }
}

/** Runs tasks one at a time, so two writes never overlap. */
export function createLock() {
  let tail: Promise<unknown> = Promise.resolve();
  return function run<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task, task);
    tail = result.catch(() => {});
    return result;
  };
}
