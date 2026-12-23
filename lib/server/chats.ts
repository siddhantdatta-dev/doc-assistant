import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { readJson, writeJsonAtomic } from "@/lib/server/fsutil";
import { DATA_DIR } from "@/lib/server/paths";
import { isPassage } from "@/lib/search";
import type { AssistantMessage, ChatMessage } from "@/lib/types";

export const MAX_SAVED_MESSAGES = 200;

const DIR = path.join(DATA_DIR, "chats");

/** Course names can contain any characters, so files are named by a hash. */
const fileFor = (course: string) =>
  path.join(DIR, `${createHash("sha256").update(course).digest("hex").slice(0, 40)}.json`);

interface StoredChat {
  course: string;
  messages: ChatMessage[];
}

/** Checks one message and keeps only the fields that are meant to be saved. */
function parseMessage(value: unknown): ChatMessage | null {
  const m = value as (Partial<Omit<AssistantMessage, "role">> & { role?: string }) | null;
  if (typeof m?.id !== "string" || m.id.length > 100 || typeof m.text !== "string") return null;

  if (m.role === "user") {
    return m.text.length <= 2000 ? { id: m.id, role: "user", text: m.text } : null;
  }
  if (
    m.role !== "assistant" ||
    m.text.length > 30000 ||
    !Array.isArray(m.sources) ||
    m.sources.length > 10 ||
    !m.sources.every(isPassage) ||
    (m.status !== "done" && m.status !== "stopped" && m.status !== "error")
  ) {
    return null;
  }
  return {
    id: m.id,
    role: "assistant",
    text: m.text,
    sources: m.sources,
    status: m.status,
    ...(typeof m.error === "string" && { error: m.error.slice(0, 500) }),
    ...(typeof m.seconds === "number" && m.seconds >= 0 && m.seconds < 36000 && { seconds: Math.round(m.seconds) }),
    ...(m.truncated === true && { truncated: true }),
    ...(m.deep === true && { deep: true }),
  };
}

/** Returns the messages to save, or null if any message is invalid. */
export function parseMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value) || value.length > 1000) return null;
  const parsed: ChatMessage[] = [];
  for (const item of value) {
    const message = parseMessage(item);
    if (!message) return null;
    parsed.push(message);
  }
  return parsed.slice(-MAX_SAVED_MESSAGES);
}

export async function loadChat(course: string): Promise<ChatMessage[]> {
  const stored = await readJson<StoredChat>(fileFor(course));
  return parseMessages(stored?.messages) ?? [];
}

export async function saveChat(course: string, messages: ChatMessage[]): Promise<void> {
  await writeJsonAtomic(fileFor(course), { course, messages } satisfies StoredChat);
}

export async function deleteChat(course: string): Promise<void> {
  await fs.rm(fileFor(course), { force: true });
}
