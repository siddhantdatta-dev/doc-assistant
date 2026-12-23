export const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"];
export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Returns why a file can't be added, or null if it can.
 * These are convenience checks in the browser. A future server must repeat them.
 */
export async function findFileProblem(file: File): Promise<string | null> {
  const name = file.name.toLowerCase();
  const extension = ACCEPTED_EXTENSIONS.find((ext) => name.endsWith(ext));

  if (!extension) return "Unsupported type. Use PDF, DOCX, TXT or MD.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_FILE_BYTES) {
    return `Larger than the ${formatBytes(MAX_FILE_BYTES)} limit.`;
  }

  let header: string;
  try {
    header = await file.slice(0, 5).text();
  } catch {
    return "Couldn't read the file. Check that it still exists, then add it again.";
  }

  if (extension === ".pdf" && header !== "%PDF-") {
    return "This doesn't look like a valid PDF.";
  }
  if (extension === ".docx" && !header.startsWith("PK")) {
    return "This doesn't look like a valid DOCX file.";
  }
  return null;
}
