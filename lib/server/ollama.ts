const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
export const CHAT_MODEL = process.env.OLLAMA_MODEL || "qwen3.5:4b";
export const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text";

// Ollama reloads a model whenever a request asks for a different context size,
// so every call uses the same one, and models stay loaded between questions.
const NUM_CTX = 12288;
const KEEP_ALIVE = "30m";

/** Short answers need little room. */
const NORMAL_PREDICT = 400;
/** Deep mode: up to THINKING_CAP tokens of reasoning, plus room for the answer. */
const DEEP_PREDICT = 2200;
const THINKING_CAP = 1500;

/** A request is only abandoned after the model has been silent this long. */
const IDLE_MS = Number(process.env.OLLAMA_IDLE_SECONDS || 90) * 1000;

/** An error whose message is safe and useful to show to the person. */
export class ServiceError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

class OllamaHttpError extends ServiceError {
  httpStatus: number;
  detail: string;
  constructor(message: string, httpStatus: number, detail: string) {
    super(message);
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

/** The model produced no answer text at all. */
export class EmptyAnswerError extends Error {}

export function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}

interface Guard {
  signal: AbortSignal;
  /** Call whenever the model sends something, to restart the silence timer. */
  ping: () => void;
  stop: () => void;
}

/** Aborts when the caller aborts, or when nothing has happened for `ms`. */
function guard(caller: AbortSignal, ms: number): Guard {
  const controller = new AbortController();
  if (caller.aborted) controller.abort(caller.reason);
  else caller.addEventListener("abort", () => controller.abort(caller.reason), { once: true });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const ping = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(new DOMException("Silent", "TimeoutError")), ms);
  };
  ping();
  return { signal: controller.signal, ping, stop: () => clearTimeout(timer) };
}

async function post(
  path: string,
  body: { model: string } & Record<string, unknown>,
  signal: AbortSignal,
  idleMs: number,
): Promise<{ response: Response; guard: Guard }> {
  const g = guard(signal, idleMs);
  let response: Response;
  try {
    response = await fetch(`${OLLAMA_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: g.signal,
    });
  } catch (error) {
    g.stop();
    console.error(error);
    if (isTimeout(error)) {
      throw new ServiceError("The model stopped responding. Try again, or ask a narrower question.", 504);
    }
    throw new ServiceError("Couldn’t reach Ollama. Make sure it’s running, then try again.");
  }

  if (!response.ok) {
    g.stop();
    const detail = await response.text();
    console.error("Ollama error", response.status, detail);
    throw new OllamaHttpError(
      response.status === 404
        ? `The model “${body.model}” isn’t installed. Run: ollama pull ${body.model}`
        : `Ollama failed (status ${response.status}). See the terminal for details.`,
      response.status,
      detail,
    );
  }
  return { response, guard: g };
}

/** For calls that return one JSON document rather than a stream. */
async function postJson(
  path: string,
  body: { model: string } & Record<string, unknown>,
  signal: AbortSignal,
): Promise<unknown> {
  const { response, guard: g } = await post(path, body, signal, IDLE_MS);
  try {
    return await response.json();
  } catch (error) {
    if (isTimeout(error)) {
      throw new ServiceError("The model stopped responding. Try again.", 504);
    }
    throw error;
  } finally {
    g.stop();
  }
}

export async function embedTexts(texts: string[], signal: AbortSignal): Promise<number[][]> {
  const data = (await postJson(
    "/api/embed",
    { model: EMBED_MODEL, input: texts, keep_alive: KEEP_ALIVE },
    signal,
  )) as { embeddings?: unknown };
  if (!Array.isArray(data?.embeddings) || data.embeddings.length !== texts.length) {
    throw new ServiceError("Ollama returned unexpected search data. Try again.");
  }
  return data.embeddings as number[][];
}

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export type ChatEvent =
  | { type: "thinking"; text: string }
  | { type: "token"; text: string }
  | { type: "end"; truncated: boolean };

function open(messages: ChatTurn[], think: boolean, predict: number, signal: AbortSignal) {
  return post(
    "/api/chat",
    {
      model: CHAT_MODEL,
      messages,
      stream: true,
      think,
      keep_alive: KEEP_ALIVE,
      options: {
        num_ctx: NUM_CTX,
        num_predict: predict,
        // Slightly looser when it is reasoning, tighter for short plain answers.
        temperature: think ? 0.6 : 0.4,
      },
    },
    signal,
    IDLE_MS,
  );
}

interface Piece {
  thinking: string;
  content: string;
  /** Set on the last line: why the model stopped ("stop", or "length" if cut off). */
  doneReason?: string;
}

function parseLine(line: string): Piece | null {
  if (!line.trim()) return null;
  const data = JSON.parse(line);
  return {
    thinking: typeof data?.message?.thinking === "string" ? data.message.thinking : "",
    content: typeof data?.message?.content === "string" ? data.message.content : "",
    doneReason: data?.done ? String(data.done_reason ?? "stop") : undefined,
  };
}

/** Reads Ollama's streamed lines. Leaving early closes the connection, which stops the model. */
async function* readPieces(response: Response, g: Guard): AsyncGenerator<Piece> {
  if (!response.body) throw new ServiceError("Ollama sent no answer. Try again.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      g.ping();
      buffered += decoder.decode(value, { stream: true });
      const lines = buffered.split("\n");
      buffered = lines.pop() ?? "";
      for (const line of lines) {
        const piece = parseLine(line);
        if (piece) yield piece;
      }
    }
    const piece = parseLine(buffered);
    if (piece) yield piece;
  } finally {
    g.stop();
    reader.cancel().catch(() => {});
  }
}

/**
 * Starts a chat and returns the answer as it is written. In deep mode the model
 * reasons first (shown as "thinking" events) but only for a limited time: if it
 * hasn't answered by then, it is stopped and asked to answer from its notes.
 * Connection problems are thrown here, before any streaming begins.
 */
export async function startChat(
  messages: ChatTurn[],
  signal: AbortSignal,
  deep: boolean,
): Promise<AsyncGenerator<ChatEvent>> {
  let thinkingOn = deep;
  let first: Awaited<ReturnType<typeof open>>;
  try {
    first = await open(messages, deep, deep ? DEEP_PREDICT : NORMAL_PREDICT, signal);
  } catch (error) {
    // Some models can't think. Answer without it rather than fail.
    if (
      deep &&
      error instanceof OllamaHttpError &&
      error.httpStatus === 400 &&
      /think/i.test(error.detail)
    ) {
      thinkingOn = false;
      first = await open(messages, false, NORMAL_PREDICT, signal);
    } else {
      throw error;
    }
  }

  async function* events(): AsyncGenerator<ChatEvent> {
    let produced = false;
    let truncated = false;
    let capped = false;
    let thoughtCount = 0;
    let notes = "";

    for await (const piece of readPieces(first.response, first.guard)) {
      if (piece.thinking) {
        thoughtCount++;
        notes += piece.thinking;
        yield { type: "thinking", text: piece.thinking };
        if (!produced && thoughtCount >= THINKING_CAP) {
          capped = true;
          break;
        }
      }
      if (piece.content) {
        produced = true;
        yield { type: "token", text: piece.content };
      }
      if (piece.doneReason) truncated = piece.doneReason === "length";
    }

    if (produced) {
      yield { type: "end", truncated };
      return;
    }
    if (!thinkingOn) throw new EmptyAnswerError();

    // Thinking ran out of time or room before any answer: write it without thinking,
    // keeping what the model worked out so far.
    yield {
      type: "thinking",
      text: capped
        ? "\n\n[Stopped thinking at the time limit. Writing the answer now.]"
        : "\n\n[Writing the answer now.]",
    };
    const last = messages[messages.length - 1];
    const draft = notes.trim()
      ? `\n\nYour private notes so far (may be incomplete):\n${notes.slice(-6000)}\n\nNow write the final short answer.`
      : "";
    const second = await open(
      [...messages.slice(0, -1), { ...last, content: last.content + draft }],
      false,
      NORMAL_PREDICT,
      signal,
    );
    for await (const piece of readPieces(second.response, second.guard)) {
      if (piece.content) {
        produced = true;
        yield { type: "token", text: piece.content };
      }
      if (piece.doneReason) truncated = piece.doneReason === "length";
    }
    if (!produced) throw new EmptyAnswerError();
    yield { type: "end", truncated };
  }
  return events();
}

/**
 * Turns a follow-up like "but what if there's friction?" into a standalone
 * search query, using the conversation. Returns null if it can't.
 */
export async function rewriteSearchQuery(
  history: ChatTurn[],
  question: string,
  signal: AbortSignal,
): Promise<string | null> {
  const conversation = history
    .slice(-4)
    .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content.slice(0, 600)}`)
    .join("\n");
  const data = (await postJson(
    "/api/chat",
    {
      model: CHAT_MODEL,
      messages: [
        {
          role: "system",
          content:
            "Rewrite the student's newest message as one short, standalone search query for their lecture notes. Include the key terms and topic from the conversation that the message refers to. Output only the query.",
        },
        { role: "user", content: `${conversation}\nStudent: ${question}` },
      ],
      stream: false,
      think: false,
      keep_alive: KEEP_ALIVE,
      options: { num_ctx: NUM_CTX, num_predict: 60, temperature: 0 },
    },
    signal,
  )) as { message?: { content?: unknown } };
  const text = data?.message?.content;
  return typeof text === "string" && text.trim() ? text.trim().slice(0, 300) : null;
}
