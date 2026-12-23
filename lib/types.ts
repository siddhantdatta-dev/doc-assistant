/** Shared by the browser and the server. Must not import server-only code. */
import type { Passage } from "@/lib/search";

export interface LectureMeta {
  id: string;
  course: string;
  title: string;
  addedAt: string;
}

export interface IngestJob {
  id: string;
  name: string;
  detail: string;
  failed: boolean;
}

export interface UserMessage {
  id: string;
  role: "user";
  text: string;
}

export interface AssistantMessage {
  id: string;
  role: "assistant";
  text: string;
  sources: Passage[];
  status: "streaming" | "done" | "stopped" | "error";
  error?: string;
  /** How long the answer took, in whole seconds. */
  seconds?: number;
  /** The answer hit its length limit and stops mid-thought. */
  truncated?: boolean;
  /** Written with the slower "think deeper" mode. */
  deep?: boolean;
  /** In memory only, never saved: the model's reasoning, while it is being written. */
  thinking?: string;
  /** In memory only, never saved: when the answer was requested. */
  startedAt?: number;
}

export type ChatMessage = UserMessage | AssistantMessage;

/** The part of a conversation that is sent back to the server for follow-ups. */
export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}
