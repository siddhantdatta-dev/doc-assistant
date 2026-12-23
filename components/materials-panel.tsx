"use client";

import { AlertCircle, FileText, LoaderCircle, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";

import { ACCEPTED_EXTENSIONS, MAX_FILES, MAX_FILE_BYTES, formatBytes } from "@/lib/files";
import type { IngestJob, LectureMeta } from "@/lib/types";

interface MaterialsPanelProps {
  course: string;
  lectures: LectureMeta[];
  loadStatus: "loading" | "error" | "ready";
  jobs: IngestJob[];
  error: string | null;
  onAdd: (files: File[]) => void;
  onDelete: (id: string) => Promise<void>;
  onDeleteCourse: () => Promise<void>;
  onRetry: () => void;
  onDismissJob: (id: string) => void;
  onDismissError: () => void;
}

export function MaterialsPanel({
  course,
  lectures,
  loadStatus,
  jobs,
  error,
  onAdd,
  onDelete,
  onDeleteCourse,
  onRetry,
  onDismissJob,
  onDismissError,
}: MaterialsPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  // One pending confirmation at a time: a lecture id, "course", or nothing.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Stop the browser from opening a file that is dropped outside the drop area.
  useEffect(() => {
    const block = (event: globalThis.DragEvent) => event.preventDefault();
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setIsDragging(false);
    onAdd(Array.from(event.dataTransfer.files));
  }

  async function confirmDelete(action: () => Promise<void>) {
    setBusy(true);
    await action();
    setBusy(false);
    setConfirming(null);
  }

  const confirmButtons = (action: () => Promise<void>, label: string) => (
    <span className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => confirmDelete(action)}
        className="button-quiet !text-danger"
      >
        {busy ? "Deleting…" : label}
      </button>
      <button type="button" disabled={busy} onClick={() => setConfirming(null)} className="button-quiet">
        Cancel
      </button>
    </span>
  );

  return (
    <div className="space-y-4">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false);
        }}
        onDrop={handleDrop}
        className={`rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
          isDragging ? "border-accent bg-accent/10" : "border-line"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_EXTENSIONS.join(",")}
          className="hidden"
          onChange={(event) => {
            onAdd(Array.from(event.target.files ?? []));
            // Lets the same file be picked again after it is deleted.
            event.target.value = "";
          }}
        />
        <button type="button" onClick={() => inputRef.current?.click()} className="button-secondary">
          <Upload size={16} aria-hidden />
          Add lecture files
        </button>
        <p className="mt-2 text-sm text-muted">
          Or drop files here. PDF, DOCX, TXT or MD, up to {formatBytes(MAX_FILE_BYTES)} each,{" "}
          {MAX_FILES} at a time. Each file becomes one lecture of {course}.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start justify-between gap-2 rounded-lg border border-danger/40 p-3 text-sm text-danger">
          <p className="flex items-start gap-2">
            <AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />
            {error}
          </p>
          <button type="button" onClick={onDismissError} aria-label="Dismiss error" className="button-icon">
            <X size={16} aria-hidden />
          </button>
        </div>
      )}

      {jobs.length > 0 && (
        <ul aria-label="Files being added" className="space-y-2 text-sm">
          {jobs.map((job) => (
            <li
              key={job.id}
              role={job.failed ? "alert" : "status"}
              className={`flex items-start gap-2 rounded-lg border p-3 ${job.failed ? "border-danger/40" : "border-line"}`}
            >
              {job.failed ? (
                <AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0 text-danger" />
              ) : (
                <LoaderCircle size={16} aria-hidden className="mt-0.5 shrink-0 animate-spin text-muted" />
              )}
              <div className="min-w-0 flex-1 break-words">
                <p className="font-medium">{job.name}</p>
                <p className={job.failed ? "text-danger" : "text-muted"}>{job.detail}</p>
              </div>
              {job.failed && (
                <button type="button" onClick={() => onDismissJob(job.id)} aria-label={`Dismiss ${job.name}`} className="button-icon">
                  <X size={16} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {loadStatus === "loading" && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted">
          <LoaderCircle size={16} aria-hidden className="animate-spin" />
          Loading your library…
        </p>
      )}

      {loadStatus === "error" && (
        <div role="alert" className="space-y-2 text-sm">
          <p className="text-danger">Couldn’t load your library.</p>
          <button type="button" onClick={onRetry} className="button-secondary">
            Try again
          </button>
        </div>
      )}

      {loadStatus === "ready" && lectures.length === 0 && jobs.length === 0 && (
        <p className="text-sm text-muted">No lectures in this course yet.</p>
      )}

      {lectures.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {lectures.map((lecture) => (
            <li key={lecture.id} className="flex items-center gap-3 py-2">
              <FileText size={18} aria-hidden className="shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm" title={lecture.title}>
                  {lecture.title}
                </span>
                <span className="block text-xs text-muted">
                  Added {new Date(lecture.addedAt).toLocaleDateString()}
                </span>
              </span>
              {confirming === lecture.id ? (
                confirmButtons(() => onDelete(lecture.id), "Delete")
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(lecture.id)}
                  aria-label={`Delete ${lecture.title}`}
                  className="button-icon"
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex justify-end">
        {confirming === "course" ? (
          confirmButtons(onDeleteCourse, `Delete ${course} and its lectures`)
        ) : (
          <button type="button" onClick={() => setConfirming("course")} className="button-quiet">
            Delete course
          </button>
        )}
      </div>
    </div>
  );
}
