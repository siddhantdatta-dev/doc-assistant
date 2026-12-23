import type { Passage } from "@/lib/search";
import type { HistoryMessage } from "@/lib/types";

interface StreamOptions {
  course: string;
  question: string;
  history: HistoryMessage[];
  /** Passages the previous answer was built on, kept in view for follow-ups. */
  previousSources: Passage[];
  /** Let the model reason for a limited time before it answers. Slower. */
  deep: boolean;
  signal: AbortSignal;
  onSources: (sources: Passage[]) => void;
  onThinking: (text: string) => void;
  onToken: (text: string) => void;
}

type StreamLine =
  | { type: "sources"; sources: Passage[] }
  | { type: "thinking"; text: string }
  | { type: "token"; text: string }
  | { type: "done"; truncated?: boolean }
  | { type: "error"; message: string };

/**
 * Asks the server to answer from a course's lectures and reports the answer as
 * it arrives. Resolves when the answer is complete, with whether it was cut
 * short, and throws if it fails.
 */
export async function streamAnswer(options: StreamOptions): Promise<{ truncated: boolean }> {
  const { course, question, history, previousSources, deep, signal } = options;

  let response: Response;
  try {
    response = await fetch("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ course, question, history, previousPassages: previousSources, deep }),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Couldn't reach the app's server. Is it still running?");
  }

  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error ?? "Couldn't get an answer. Try again.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let finished = false;
  let truncated = false;

  function handle(text: string) {
    if (!text.trim()) return;
    const message: StreamLine = JSON.parse(text);
    if (message.type === "sources") options.onSources(message.sources);
    else if (message.type === "thinking") options.onThinking(message.text);
    else if (message.type === "token") options.onToken(message.text);
    else if (message.type === "error") throw new Error(message.message);
    else {
      finished = true;
      truncated = message.truncated === true;
    }
  }

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
    const lines = buffered.split("\n");
    buffered = lines.pop() ?? "";
    lines.forEach(handle);
  }
  handle(buffered);

  if (!finished) throw new Error("The answer was interrupted. Try again.");
  return { truncated };
}
