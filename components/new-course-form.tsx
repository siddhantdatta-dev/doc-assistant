"use client";

import { useState, type FormEvent } from "react";

interface NewCourseFormProps {
  /** Returns an error message, or null when the course was created. */
  onCreate: (name: string) => Promise<string | null>;
  onCancel?: () => void;
  autoFocus?: boolean;
}

export function NewCourseForm({ onCreate, onCancel, autoFocus }: NewCourseFormProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const problem = await onCreate(name);
    setPending(false);
    setError(problem);
    if (!problem) setName("");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <label htmlFor="new-course" className="block text-sm font-medium">
        Course name
      </label>
      <div className="flex gap-2">
        <input
          id="new-course"
          value={name}
          autoFocus={autoFocus}
          maxLength={80}
          placeholder="For example: Physics 101"
          aria-describedby={error ? "new-course-error" : undefined}
          aria-invalid={error ? true : undefined}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onCancel?.();
          }}
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 placeholder:text-muted"
        />
        <button type="submit" disabled={name.trim() === "" || pending} className="button-primary">
          {pending ? "Creating…" : "Create"}
        </button>
      </div>
      {error && (
        <p id="new-course-error" role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
