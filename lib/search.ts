export interface Passage {
  source: string;
  text: string;
}

export const MAX_PASSAGES = 10;
export const PASSAGE_CHARS = 1200;
const OVERLAP_CHARS = 200;
export const EMBED_BATCH = 32;

export function isPassage(value: unknown): value is Passage {
  const passage = value as Passage | null;
  return (
    typeof passage?.source === "string" &&
    passage.source.length <= 500 &&
    typeof passage.text === "string" &&
    passage.text.length <= PASSAGE_CHARS
  );
}

/** Splits text into overlapping passages, breaking between words. */
export function splitIntoPassages(source: string, text: string): Passage[] {
  // Line breaks are kept, so lists and tables stay readable.
  const clean = text
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const passages: Passage[] = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + PASSAGE_CHARS, clean.length);
    if (end < clean.length) {
      const space = Math.max(
        clean.lastIndexOf(" ", end),
        clean.lastIndexOf("\n", end),
      );
      if (space > start + PASSAGE_CHARS / 2) end = space;
    }
    passages.push({ source, text: clean.slice(start, end).trim() });
    if (end === clean.length) break;
    start = end - OVERLAP_CHARS;
  }
  return passages;
}

function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

/** BM25 keyword score of each passage for the question. */
function keywordScores(question: string, passages: Passage[]): number[] {
  const docs = passages.map((passage) => words(passage.text));
  const averageLength =
    docs.reduce((total, doc) => total + doc.length, 0) / docs.length;
  const scores = new Array<number>(docs.length).fill(0);

  for (const term of new Set(words(question))) {
    const counts = docs.map((doc) => doc.filter((word) => word === term).length);
    const matching = counts.filter((count) => count > 0).length;
    const rarity = Math.log(1 + (docs.length - matching + 0.5) / (matching + 0.5));

    counts.forEach((count, i) => {
      const lengthPenalty = 1.2 * (0.25 + (0.75 * docs[i].length) / averageLength);
      scores[i] += (rarity * count * 2.2) / (count + lengthPenalty);
    });
  }
  return scores;
}

function similarity(a: number[], b: number[]): number {
  let dot = 0;
  let lengthA = 0;
  let lengthB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    lengthA += a[i] * a[i];
    lengthB += b[i] * b[i];
  }
  return dot / (Math.sqrt(lengthA * lengthB) || 1);
}

/**
 * Picks passages by combining two rankings: meaning (embeddings) and exact
 * words (BM25), using reciprocal rank fusion.
 */
export function findPassages(
  question: string,
  questionVector: number[],
  passages: Passage[],
  vectors: number[][],
  limit = MAX_PASSAGES,
): Passage[] {
  const combined = new Array<number>(passages.length).fill(0);
  const addRanking = (scores: number[], include: (score: number) => boolean) => {
    scores
      .map((score, i) => ({ score, i }))
      .filter((item) => include(item.score))
      .sort((a, b) => b.score - a.score)
      .forEach((item, rank) => (combined[item.i] += 1 / (60 + rank)));
  };

  addRanking(vectors.map((v) => similarity(questionVector, v)), () => true);
  addRanking(keywordScores(question, passages), (score) => score > 0);

  return passages
    .map((passage, i) => ({ passage, score: combined[i] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.passage);
}
