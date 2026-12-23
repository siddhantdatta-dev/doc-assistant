import { useState } from "react";

import type { Passage } from "@/lib/search";

/** Renders **bold** without inserting any HTML from the model. */
function inline(text: string) {
  return text
    .split(/\*\*(.+?)\*\*/g)
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}

interface Block {
  isList: boolean;
  /** True for text the model marked as coming from outside the notes. */
  outside: boolean;
  lines: string[];
}

// Matches "Beyond your notes:" even when the model wraps it in bold.
const OUTSIDE = /^\**\s*beyond your notes\s*:?\s*\**\s*:?\s*/i;
const BULLET = /^([-*•]|\d+\.)\s+/;

/** Groups the model's lines into paragraphs and bullet lists. */
function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let startNew = true;
  let inOutside = false;

  for (const raw of text.split("\n")) {
    const line = raw.trim().replace(/^#+\s*/, "");
    if (!line) {
      startNew = true;
      inOutside = false;
      continue;
    }

    const marker = OUTSIDE.test(line);
    if (marker) inOutside = true;
    const isList = BULLET.test(line);
    const content = line.replace(OUTSIDE, "").replace(BULLET, "");
    const last = blocks.at(-1);

    if (marker && content === "") {
      // The label sits alone on its line; what follows belongs to it.
      blocks.push({ isList: false, outside: true, lines: [] });
    } else if (!startNew && last && last.isList === isList && last.outside === inOutside) {
      last.lines.push(content);
    } else {
      blocks.push({ isList, outside: inOutside, lines: [content] });
    }
    startNew = false;
  }
  return blocks.filter((block) => block.lines.length > 0 || block.outside);
}

/** The passages are only put on the page once opened, which keeps long chats light. */
function SourceList({ sources, cited }: { sources: Passage[]; cited: Set<number> }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Passages used ({sources.length})</summary>
      {open && (
        <ol className="mt-2 space-y-3">
          {sources.map((passage, i) => (
            <li key={i}>
              <p className="font-medium">
                [{i + 1}] {passage.source}
                {cited.has(i + 1) && <span className="text-accent"> · cited</span>}
              </p>
              <p className="whitespace-pre-wrap text-muted">{passage.text}</p>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}

interface AnswerViewProps {
  text: string;
  sources: Passage[];
  /** While the answer is still being written, citation checks are skipped. */
  streaming: boolean;
}

export function AnswerView({ text, sources, streaming }: AnswerViewProps) {
  const cited = new Set(
    [...text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)].flatMap((match) =>
      match[1].split(",").map(Number),
    ),
  );
  const badCitation = [...cited].some((n) => n < 1 || n > sources.length);
  // Neighbouring blocks that are all from the notes, or all from outside them, share one box.
  const groups: { outside: boolean; blocks: Block[] }[] = [];
  for (const block of toBlocks(text)) {
    const last = groups.at(-1);
    if (last && last.outside === block.outside) last.blocks.push(block);
    else groups.push({ outside: block.outside, blocks: [block] });
  }

  return (
    <div className="space-y-3 break-words leading-relaxed">
      {groups.map((group, i) => (
        <div key={i} className={group.outside ? "space-y-3 border-l-2 border-accent pl-3" : "space-y-3"}>
          {group.outside && (
            <p className="-mb-1 text-xs font-semibold uppercase tracking-wide text-accent">
              Beyond your notes
            </p>
          )}
          {group.blocks.map((block, j) =>
            block.isList ? (
              <ul key={j} className="list-disc space-y-1 pl-5">
                {block.lines.map((line, k) => (
                  <li key={k}>{inline(line)}</li>
                ))}
              </ul>
            ) : block.lines.length > 0 ? (
              <p key={j}>{inline(block.lines.join(" "))}</p>
            ) : null,
          )}
        </div>
      ))}

      {!streaming && badCitation && (
        <p role="note" className="text-sm text-danger">
          This answer cites a passage that doesn’t exist. Check it against the passages below.
        </p>
      )}

      {!streaming && sources.length > 0 && <SourceList sources={sources} cited={cited} />}
    </div>
  );
}
