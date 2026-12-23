"use client";

import { AlertCircle, ArrowUp, Brain, LoaderCircle, Square } from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { AnswerView } from "@/components/answer-view";
import type { AssistantMessage, ChatMessage } from "@/lib/types";

interface ChatProps {
  course: string;
  lectureCount: number;
  messages: ChatMessage[];
  /** Whether this course's saved chat has been loaded yet. */
  chatStatus: "loading" | "error" | "ready";
  onSend: (text: string) => void;
  onStop: () => void;
  onRetry: () => void;
  onDeepen: () => void;
  onReloadChat: () => void;
}

/** Counts seconds since `since` while it is on screen. */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <>{Math.max(0, Math.round((now - since) / 1000))} s</>;
}

function Waiting({ message }: { message: AssistantMessage }) {
  const label = message.deep
    ? "Thinking deeper…"
    : message.sources.length > 0
      ? "Writing an answer…"
      : "Searching your lectures…";
  return (
    <p className="flex items-center gap-2 text-muted">
      <LoaderCircle size={18} aria-hidden className="animate-spin" />
      {label}
      {message.startedAt !== undefined && (
        <span className="text-sm">
          (<Elapsed since={message.startedAt} />)
        </span>
      )}
    </p>
  );
}

interface MessageViewProps {
  message: ChatMessage;
  isLast: boolean;
  onSend: (text: string) => void;
  onRetry: () => void;
  onDeepen: () => void;
}

/**
 * One message. It only redraws when its own message changes, so a long chat
 * stays smooth while another answer is being written or a question typed.
 */
const MessageView = memo(function MessageView({
  message,
  isLast,
  onSend,
  onRetry,
  onDeepen,
}: MessageViewProps) {
  // Off-screen messages are skipped by the browser until they scroll into view.
  const offscreenSkip =
    message.role === "assistant" && message.status === "streaming"
      ? ""
      : "[content-visibility:auto] [contain-intrinsic-size:auto_120px]";

  if (message.role === "user") {
    return (
      <div className={`flex justify-end ${offscreenSkip}`}>
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-accent px-4 py-2 text-on-accent">
          {message.text}
        </p>
      </div>
    );
  }

  return (
    <div aria-busy={message.status === "streaming"} className={`space-y-2 ${offscreenSkip}`}>
      {message.status === "streaming" && message.text === "" && <Waiting message={message} />}

      {message.thinking && (
        <details open={message.status === "streaming"} className="text-sm">
          <summary className="cursor-pointer font-medium text-muted">Reasoning</summary>
          <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap text-muted">
            {message.thinking}
          </p>
        </details>
      )}

      {message.text !== "" && (
        <AnswerView
          text={message.text}
          sources={message.sources}
          streaming={message.status === "streaming"}
        />
      )}

      {message.status === "stopped" && (
        <p className="text-sm text-muted">
          {message.text === "" ? "Stopped." : "Stopped. This answer is incomplete."}
        </p>
      )}

      {message.status === "done" && (
        <p className="text-xs text-muted">
          {message.seconds !== undefined && `Answered in ${message.seconds} s`}
          {message.deep && " · thought deeper"}
        </p>
      )}

      {message.truncated && message.status === "done" && (
        <p className="text-sm text-muted">
          Cut short to keep it brief.{" "}
          {isLast && (
            <button
              type="button"
              onClick={() => onSend("Please continue from where you stopped.")}
              className="underline underline-offset-4"
            >
              Continue
            </button>
          )}
        </p>
      )}

      {isLast && message.status === "done" && !message.deep && (
        <button type="button" onClick={onDeepen} className="button-quiet !px-0">
          <Brain size={14} aria-hidden />
          Think deeper
          <span className="font-normal no-underline">(slower, about a minute or two)</span>
        </button>
      )}

      {message.status === "error" && (
        <div role="alert" className="space-y-2">
          <p className="flex items-start gap-2 text-danger">
            <AlertCircle size={18} aria-hidden className="mt-0.5 shrink-0" />
            {message.error}
          </p>
          {isLast && (
            <button type="button" onClick={onRetry} className="button-secondary">
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
});

interface ComposerProps {
  course: string;
  enabled: boolean;
  isGenerating: boolean;
  placeholder: string;
  onSend: (text: string) => void;
  onStop: () => void;
}

/**
 * The message box keeps what you are typing to itself, so typing never makes
 * the conversation above it redraw.
 */
const Composer = memo(function Composer({
  course,
  enabled,
  isGenerating,
  placeholder,
  onSend,
  onStop,
}: ComposerProps) {
  const [draft, setDraft] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = enabled && !isGenerating && draft.trim() !== "";

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    onSend(draft.trim());
    setDraft("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  }

  return (
    <form onSubmit={submit} className="border-t border-line px-4 py-3 sm:px-8">
      <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-line bg-surface p-2 focus-within:border-accent">
        <textarea
          ref={textareaRef}
          aria-label={`Message about ${course}`}
          value={draft}
          rows={1}
          maxLength={2000}
          disabled={!enabled}
          placeholder={placeholder}
          onChange={(event) => {
            setDraft(event.target.value);
            const el = event.target;
            el.style.height = "auto";
            el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          className="max-h-[200px] min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 placeholder:text-muted focus-visible:!outline-none disabled:cursor-not-allowed"
        />
        {isGenerating ? (
          <button type="button" onClick={onStop} aria-label="Stop answering" className="button-primary !rounded-full !p-2.5">
            <Square size={16} aria-hidden fill="currentColor" />
          </button>
        ) : (
          <button type="submit" disabled={!canSend} aria-label="Send" className="button-primary !rounded-full !p-2.5">
            <ArrowUp size={16} aria-hidden />
          </button>
        )}
      </div>
      <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-muted">
        Answers can be wrong. Check the passages shown under each one.
      </p>
    </form>
  );
});

export function Chat({
  course,
  lectureCount,
  messages,
  chatStatus,
  onSend,
  onStop,
  onRetry,
  onDeepen,
  onReloadChat,
}: ChatProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  // The parent passes new function objects on every render. These wrappers never
  // change, which is what lets the messages and the message box skip redrawing.
  const latest = useRef({ onSend, onStop, onRetry, onDeepen });
  useEffect(() => {
    latest.current = { onSend, onStop, onRetry, onDeepen };
  });
  const send = useCallback((text: string) => {
    stickToBottom.current = true;
    latest.current.onSend(text);
  }, []);
  const stop = useCallback(() => latest.current.onStop(), []);
  const retry = useCallback(() => latest.current.onRetry(), []);
  const deepen = useCallback(() => latest.current.onDeepen(), []);

  const last = messages.at(-1);
  const isGenerating = last?.role === "assistant" && last.status === "streaming";
  const hasLectures = lectureCount > 0;
  const ready = chatStatus === "ready";

  // Keep the newest text in view unless the person has scrolled up to read.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, chatStatus]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8"
      >
        <div className="mx-auto max-w-3xl space-y-6">
          {chatStatus === "loading" && (
            <p role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
              <LoaderCircle size={18} aria-hidden className="animate-spin" />
              Loading your chat…
            </p>
          )}

          {chatStatus === "error" && (
            <div role="alert" className="space-y-3 py-16 text-center">
              <p className="text-danger">Couldn’t load the saved chat for this course.</p>
              <button type="button" onClick={onReloadChat} className="button-secondary">
                Try again
              </button>
            </div>
          )}

          {ready && messages.length === 0 && (
            <div className="py-16 text-center">
              <h2 className="text-xl font-semibold">
                {hasLectures ? `Ask anything about ${course}` : `Add notes to ${course}`}
              </h2>
              <p className="mt-2 text-muted">
                {hasLectures
                  ? `Answers come from all ${lectureCount} ${lectureCount === 1 ? "lecture" : "lectures"} in this course, and you can ask follow-up questions.`
                  : "Open Materials and add your lecture files. Then you can ask questions about the whole course."}
              </p>
            </div>
          )}

          {messages.map((message) => (
            <MessageView
              key={message.id}
              message={message}
              isLast={message === last}
              onSend={send}
              onRetry={retry}
              onDeepen={deepen}
            />
          ))}
        </div>
      </div>

      <p className="sr-only" role="status">
        {isGenerating ? "Writing an answer" : last?.role === "assistant" && last.status === "done" ? "Answer ready" : ""}
      </p>

      <Composer
        course={course}
        enabled={ready && hasLectures}
        isGenerating={isGenerating}
        placeholder={hasLectures ? `Ask about ${course}` : "Add lecture files to start chatting"}
        onSend={send}
        onStop={stop}
      />
    </div>
  );
}
