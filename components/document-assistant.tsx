"use client";

import { AlertCircle, Menu, Paperclip, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Chat } from "@/components/chat";
import { MaterialsPanel } from "@/components/materials-panel";
import { NewCourseForm } from "@/components/new-course-form";
import { Sidebar } from "@/components/sidebar";
import { streamAnswer } from "@/lib/answer";
import { loadChat, saveChat, waitForSaves } from "@/lib/chats";
import { MAX_FILES } from "@/lib/files";
import {
  createCourse as createCourseOnServer,
  deleteCourse as deleteCourseOnServer,
  deleteLecture,
  fetchCourses,
  fetchLibrary,
  ingestFile,
  rememberCourse,
} from "@/lib/library";
import type {
  AssistantMessage,
  ChatMessage,
  HistoryMessage,
  IngestJob,
  LectureMeta,
} from "@/lib/types";

type Status = "loading" | "error" | "ready";

/** The finished turns of a conversation, as the server needs them for follow-ups. */
function toHistory(messages: ChatMessage[]): HistoryMessage[] {
  return messages.flatMap((message): HistoryMessage[] => {
    if (message.role === "user") return [{ role: "user", content: message.text.slice(0, 2500) }];
    return message.status === "done" && message.text
      ? [{ role: "assistant", content: message.text.slice(0, 2500) }]
      : [];
  });
}

export function DocumentAssistant() {
  const [lectures, setLectures] = useState<LectureMeta[]>([]);
  const [courseList, setCourseList] = useState<string[]>([]);
  const [loadStatus, setLoadStatus] = useState<Status>("loading");
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<IngestJob[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>({});
  const [chatStatus, setChatStatus] = useState<Record<string, Status>>({});
  const [materialsOpen, setMaterialsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const controllers = useRef(new Map<string, AbortController>());
  // Files are added one after another, so indexing never runs in parallel.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  // The version of each chat that is known to be on disk.
  const savedRef = useRef(new Map<string, ChatMessage[]>());
  const loadedRef = useRef(new Set<string>());

  // ---- loading ----

  const refresh = useCallback(async () => {
    try {
      const [saved, courses] = await Promise.all([fetchLibrary(), fetchCourses()]);
      setLectures(saved);
      setCourseList(courses.courses);
      setLoadStatus("ready");
    } catch {
      setLoadStatus("error");
    }
  }, []);

  /** Loads a course's saved chat the first time the course is opened. */
  const ensureChat = useCallback(async (name: string) => {
    if (loadedRef.current.has(name)) return;
    loadedRef.current.add(name);
    setChatStatus((current) => ({ ...current, [name]: "loading" }));
    try {
      const messages = await loadChat(name);
      savedRef.current.set(name, messages);
      setChats((current) => ({ ...current, [name]: messages }));
      setChatStatus((current) => ({ ...current, [name]: "ready" }));
    } catch {
      loadedRef.current.delete(name);
      setChatStatus((current) => ({ ...current, [name]: "error" }));
    }
  }, []);

  const selectCourse = useCallback(
    (name: string, hasLectures: boolean) => {
      setSelected(name);
      setSidebarOpen(false);
      setConfirmingClear(false);
      // A course with no lectures yet starts with the upload area showing.
      setMaterialsOpen(!hasLectures);
      rememberCourse(name);
      void ensureChat(name);
    },
    [ensureChat],
  );

  // Load the library once when the page opens, and return to the last open course.
  useEffect(() => {
    let cancelled = false;
    const running = controllers.current;
    Promise.all([fetchLibrary(), fetchCourses()])
      .then(([saved, courses]) => {
        if (cancelled) return;
        setLectures(saved);
        setCourseList(courses.courses);
        setLoadStatus("ready");
        if (courses.last) {
          selectCourse(courses.last, saved.some((l) => l.course === courses.last));
        }
      })
      .catch(() => {
        if (!cancelled) setLoadStatus("error");
      });
    return () => {
      cancelled = true;
      running.forEach((controller) => controller.abort());
    };
  }, [selectCourse]);

  // Save a chat whenever an exchange has finished (never in the middle of an answer).
  useEffect(() => {
    for (const [course, messages] of Object.entries(chats)) {
      if (savedRef.current.get(course) === messages) continue;
      if (messages.some((m) => m.role === "assistant" && m.status === "streaming")) continue;
      savedRef.current.set(course, messages);
      saveChat(course, messages).catch(() =>
        setNotice("Couldn’t save this chat. It will be lost if you reload the page."),
      );
    }
  }, [chats]);

  const courseNames = [...new Set([...lectures.map((l) => l.course), ...courseList])].sort((a, b) =>
    a.localeCompare(b),
  );
  const courseLectures = lectures.filter((l) => l.course === selected);
  const messages = selected ? (chats[selected] ?? []) : [];
  const selectedChatStatus: Status = selected ? (chatStatus[selected] ?? "loading") : "ready";

  // ---- courses ----

  async function createCourse(rawName: string): Promise<string | null> {
    const name = rawName.trim();
    if (!name) return "Enter a course name.";
    try {
      const created = await createCourseOnServer(name);
      setCourseList((current) => (current.includes(created) ? current : [...current, created]));
      if (!loadedRef.current.has(created) && !lectures.some((l) => l.course === created)) {
        // A brand-new course has no saved chat to load.
        const empty: ChatMessage[] = [];
        loadedRef.current.add(created);
        savedRef.current.set(created, empty);
        setChats((current) => ({ ...current, [created]: empty }));
        setChatStatus((current) => ({ ...current, [created]: "ready" }));
      }
      selectCourse(created, lectures.some((l) => l.course === created));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Couldn't create the course.";
    }
  }

  async function deleteCourse() {
    if (!selected) return;
    const name = selected;
    controllers.current.get(name)?.abort();
    try {
      await waitForSaves(name);
      await deleteCourseOnServer(name);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : "Couldn't delete the course.");
      await refresh();
      return;
    }
    savedRef.current.delete(name);
    loadedRef.current.delete(name);
    setChats((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== name)));
    setSelected(null);
    rememberCourse(null);
    await refresh();
  }

  // ---- lectures ----

  function patchJob(id: string, patch: Partial<IngestJob>) {
    setJobs((current) => current.map((job) => (job.id === id ? { ...job, ...patch } : job)));
  }

  function addFiles(files: File[]) {
    if (!selected || files.length === 0) return;
    const course = selected;
    const accepted = files.slice(0, MAX_FILES);
    const ids = accepted.map(() => crypto.randomUUID());
    setJobs((current) => [
      ...current,
      ...accepted.map((file, i) => ({ id: ids[i], name: file.name, detail: "Waiting…", failed: false })),
    ]);
    if (files.length > MAX_FILES) {
      setLibraryError(`Add up to ${MAX_FILES} files at a time. The rest were skipped.`);
    }

    queueRef.current = queueRef.current.then(async () => {
      for (const [i, file] of accepted.entries()) {
        try {
          await ingestFile(file, course, (detail) => patchJob(ids[i], { detail }));
          setJobs((current) => current.filter((job) => job.id !== ids[i]));
          await refresh();
        } catch (error) {
          patchJob(ids[i], {
            failed: true,
            detail: error instanceof Error ? error.message : "Couldn't add this file.",
          });
        }
      }
    });
  }

  async function removeLecture(id: string) {
    try {
      await deleteLecture(id);
      await refresh();
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : "Couldn't delete the lecture.");
    }
  }

  // ---- chat ----

  /** Adds a question to a course's chat and streams the answer into it. */
  async function generate(course: string, earlier: ChatMessage[], question: string, deep = false) {
    const botId = crypto.randomUUID();
    const startedAt = Date.now();
    const controller = new AbortController();
    controllers.current.set(course, controller);

    const update = (change: (message: AssistantMessage) => AssistantMessage) =>
      setChats((current) => ({
        ...current,
        [course]: (current[course] ?? []).map((m) =>
          m.id === botId && m.role === "assistant" ? change(m) : m,
        ),
      }));
    const seconds = () => Math.round((Date.now() - startedAt) / 1000);

    setChats((current) => ({
      ...current,
      [course]: [
        ...earlier,
        { id: crypto.randomUUID(), role: "user", text: question },
        { id: botId, role: "assistant", text: "", sources: [], status: "streaming", deep, startedAt },
      ],
    }));

    const lastAnswer = earlier.findLast((m) => m.role === "assistant" && m.status === "done");
    const previousSources = lastAnswer?.role === "assistant" ? lastAnswer.sources : [];

    // Words arrive many times a second. Redrawing for each one makes the page
    // stutter, so they are collected and shown a few times a second instead.
    let pendingText = "";
    let pendingThinking = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      clearTimeout(timer);
      timer = undefined;
      if (!pendingText && !pendingThinking) return;
      const text = pendingText;
      const thinking = pendingThinking;
      pendingText = "";
      pendingThinking = "";
      update((m) => ({
        ...m,
        text: m.text + text,
        ...(thinking && { thinking: (m.thinking ?? "") + thinking }),
      }));
    };
    const queue = () => {
      timer ??= setTimeout(flush, 80);
    };

    try {
      const { truncated } = await streamAnswer({
        course,
        question,
        history: toHistory(earlier),
        previousSources,
        deep,
        signal: controller.signal,
        onSources: (sources) => update((m) => ({ ...m, sources })),
        onThinking: (text) => {
          pendingThinking += text;
          queue();
        },
        onToken: (text) => {
          pendingText += text;
          queue();
        },
      });
      flush();
      update((m) => ({ ...m, status: "done", seconds: seconds(), ...(truncated && { truncated }) }));
    } catch (error) {
      flush();
      if (controller.signal.aborted) {
        update((m) => ({ ...m, status: "stopped", seconds: seconds() }));
      } else {
        update((m) => ({
          ...m,
          status: "error",
          error: error instanceof Error ? error.message : "Couldn't get an answer. Try again.",
        }));
      }
    } finally {
      if (controllers.current.get(course) === controller) controllers.current.delete(course);
    }
  }

  function send(text: string) {
    if (selected) void generate(selected, messages, text);
  }

  function retry() {
    const failed = messages.at(-1);
    const question = messages.at(-2);
    if (selected && failed?.role === "assistant" && question?.role === "user") {
      void generate(selected, messages.slice(0, -2), question.text, failed.deep === true);
    }
  }

  /** Replaces the latest answer with one written after a longer, capped period of reasoning. */
  function deepen() {
    const question = messages.at(-2);
    if (selected && question?.role === "user") {
      void generate(selected, messages.slice(0, -2), question.text, true);
    }
  }

  function clearChat() {
    if (!selected) return;
    controllers.current.get(selected)?.abort();
    setChats((current) => ({ ...current, [selected]: [] }));
    setConfirmingClear(false);
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        courses={courseNames.map((name) => ({
          name,
          lectureCount: lectures.filter((l) => l.course === name).length,
        }))}
        selected={selected}
        open={sidebarOpen}
        onSelect={(name) => selectCourse(name, lectures.some((l) => l.course === name))}
        onCreate={createCourse}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-line px-3 py-2 sm:px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
            className="button-icon md:hidden"
          >
            <Menu size={20} aria-hidden />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">
            {selected ?? "Document Assistant"}
          </h1>
          {selected && (
            <>
              <button
                type="button"
                onClick={() => setMaterialsOpen((open) => !open)}
                aria-expanded={materialsOpen}
                aria-controls="materials"
                className="button-secondary !px-3 !py-1.5"
              >
                <Paperclip size={16} aria-hidden />
                Materials ({courseLectures.length})
              </button>
              {confirmingClear ? (
                <span className="flex items-center gap-1 text-sm">
                  Clear this chat?
                  <button type="button" onClick={clearChat} className="button-quiet !text-danger">
                    Clear
                  </button>
                  <button type="button" onClick={() => setConfirmingClear(false)} className="button-quiet">
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingClear(true)}
                  disabled={messages.length === 0}
                  aria-label="Clear chat"
                  title="Clear chat"
                  className="button-icon"
                >
                  <Trash2 size={18} aria-hidden />
                </button>
              )}
            </>
          )}
        </header>

        {notice && (
          <div role="alert" className="flex items-start justify-between gap-2 border-b border-danger/40 px-4 py-2 text-sm text-danger sm:px-8">
            <p className="flex items-start gap-2">
              <AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />
              {notice}
            </p>
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="button-icon !size-6">
              <X size={14} aria-hidden />
            </button>
          </div>
        )}

        {selected ? (
          <>
            {materialsOpen && (
              <section
                id="materials"
                aria-label={`Materials for ${selected}`}
                className="max-h-[55vh] shrink-0 overflow-y-auto border-b border-line px-4 py-4 sm:px-8"
              >
                <div className="mx-auto max-w-3xl">
                  <MaterialsPanel
                    course={selected}
                    lectures={courseLectures}
                    loadStatus={loadStatus}
                    jobs={jobs}
                    error={libraryError}
                    onAdd={addFiles}
                    onDelete={removeLecture}
                    onDeleteCourse={deleteCourse}
                    onRetry={() => {
                      setLoadStatus("loading");
                      void refresh();
                    }}
                    onDismissJob={(id) => setJobs((current) => current.filter((job) => job.id !== id))}
                    onDismissError={() => setLibraryError(null)}
                  />
                </div>
              </section>
            )}
            <Chat
              key={selected}
              course={selected}
              lectureCount={courseLectures.length}
              messages={messages}
              chatStatus={selectedChatStatus}
              onSend={send}
              onStop={() => controllers.current.get(selected)?.abort()}
              onRetry={retry}
              onDeepen={deepen}
              onReloadChat={() => void ensureChat(selected)}
            />
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
            <div className="w-full max-w-md space-y-4">
              <h2 className="text-2xl font-semibold">Study with your lecture notes</h2>
              <p className="text-muted">
                {loadStatus === "loading"
                  ? "Loading your library…"
                  : courseNames.length === 0
                    ? "Create a course, add your lecture files, then chat about the whole course."
                    : "Choose a course from the menu, or create a new one."}
              </p>
              {loadStatus === "error" && (
                <p role="alert" className="text-danger">
                  Couldn’t load your library.{" "}
                  <button type="button" className="underline" onClick={() => { setLoadStatus("loading"); void refresh(); }}>
                    Try again
                  </button>
                </p>
              )}
              <NewCourseForm onCreate={createCourse} />
              {courseNames.length > 0 && (
                <button type="button" onClick={() => setSidebarOpen(true)} className="button-quiet md:hidden">
                  Open your courses
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
