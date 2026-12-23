"use client";

import { BookOpen, Plus, X } from "lucide-react";
import { useState } from "react";

import { NewCourseForm } from "@/components/new-course-form";

interface SidebarProps {
  courses: { name: string; lectureCount: number }[];
  selected: string | null;
  open: boolean;
  onSelect: (name: string) => void;
  onCreate: (name: string) => Promise<string | null>;
  onClose: () => void;
}

export function Sidebar({ courses, selected, open, onSelect, onCreate, onClose }: SidebarProps) {
  const [creating, setCreating] = useState(false);

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={onClose}
          className="fixed inset-0 z-20 bg-black/40 md:hidden"
        />
      )}
      <aside
        aria-label="Courses"
        className={`fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-line bg-surface transition-transform md:static md:translate-x-0 ${
          open ? "translate-x-0" : "max-md:invisible max-md:-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-line p-4">
          <p className="flex items-center gap-2 font-semibold">
            <BookOpen size={20} aria-hidden className="text-accent" />
            Document Assistant
          </p>
          <button type="button" onClick={onClose} aria-label="Close menu" className="button-icon md:hidden">
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className="p-3">
          {creating ? (
            <NewCourseForm
              autoFocus
              onCancel={() => setCreating(false)}
              onCreate={async (name) => {
                const problem = await onCreate(name);
                if (!problem) setCreating(false);
                return problem;
              }}
            />
          ) : (
            <button type="button" onClick={() => setCreating(true)} className="button-secondary w-full">
              <Plus size={16} aria-hidden />
              New course
            </button>
          )}
        </div>

        <nav aria-label="Your courses" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {courses.length === 0 ? (
            <p className="px-1 text-sm text-muted">No courses yet.</p>
          ) : (
            <ul className="space-y-1">
              {courses.map((course) => (
                <li key={course.name}>
                  <button
                    type="button"
                    onClick={() => onSelect(course.name)}
                    aria-current={course.name === selected ? "true" : undefined}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm ${
                      course.name === selected
                        ? "bg-accent/15 font-medium"
                        : "hover:bg-accent/10"
                    }`}
                  >
                    <span className="min-w-0 truncate">{course.name}</span>
                    <span className="shrink-0 text-xs text-muted">
                      {course.lectureCount} {course.lectureCount === 1 ? "lecture" : "lectures"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>

        <p className="border-t border-line p-3 text-xs text-muted">
          Saved in the <code>data</code> folder. With the default setup, nothing leaves
          your computer.
        </p>
      </aside>
    </>
  );
}
