import { requestJson } from "@/lib/api";
import type { AssistantMessage, ChatMessage } from "@/lib/types";

export async function loadChat(course: string): Promise<ChatMessage[]> {
  const data = await requestJson<{ messages: ChatMessage[] }>(
    `/api/chats?course=${encodeURIComponent(course)}`,
    { cache: "no-store" },
  );
  return data.messages;
}

/** Saves for one course happen one after another, so an older save can't overwrite a newer one. */
const queues = new Map<string, Promise<unknown>>();

/** Leaves out what is only meant to exist while an answer is being written. */
function forStorage(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => {
    if (message.role === "user") return message;
    const copy: AssistantMessage = { ...message };
    delete copy.thinking;
    delete copy.startedAt;
    return copy;
  });
}

export function saveChat(course: string, messages: ChatMessage[]): Promise<void> {
  const body = { course, messages: forStorage(messages) };
  const next = (queues.get(course) ?? Promise.resolve())
    .catch(() => {})
    .then(() => requestJson<void>("/api/chats", { method: "PUT", json: body }));
  queues.set(course, next);
  return next;
}

/** Resolves once every save already started for this course has finished. */
export async function waitForSaves(course: string): Promise<void> {
  await (queues.get(course) ?? Promise.resolve()).catch(() => {});
}
