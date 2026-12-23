import { splitIntoPassages, type Passage } from "@/lib/search";

/** Reads a file in the browser and returns its text as labelled passages. */
export async function extractPassages(
  file: File,
  label: string,
): Promise<Passage[]> {
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf")) return readPdf(file, label);

  if (name.endsWith(".docx")) {
    const mammoth = (await import("mammoth")).default;
    const { value } = await mammoth.extractRawText({
      arrayBuffer: await file.arrayBuffer(),
    });
    return splitIntoPassages(label, value);
  }

  return splitIntoPassages(label, await file.text());
}

async function readPdf(file: File, label: string): Promise<Passage[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const passages: Passage[] = [];

    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "",
        )
        .join("");
      passages.push(...splitIntoPassages(`${label}, page ${number}`, text));
    }
    return passages;
  } finally {
    await task.destroy();
  }
}
