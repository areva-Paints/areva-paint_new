/*
 * Extract text from a shade-reference PDF in a browser worker.
 * Page limits and cleanup bound preview work; the PDF upload itself is handled by a separate authenticated API.
 */
import { COLOUR_FAMILIES, type ShadeFamily } from "../data/shadeFamilies";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
GlobalWorkerOptions.workerSrc = worker;
/* Extract bounded text for an import preview; always destroy the PDF worker, including errors. */
export async function readPdfText(file: File) {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  task.onPassword = () => {
    void task.destroy();
  };
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 50)
      throw Error(
        "Preview supports PDFs with up to 50 pages. The reference PDF is still uploaded.",
      );
    const lines: string[] = [];
    const headings = new Set<ShadeFamily>();
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const labels = content.items.flatMap((item) => "str" in item && item.str.trim() ? [item.str.trim()] : []);
      const heading = COLOUR_FAMILIES.find((f) => labels.includes(f));
      if (heading) headings.add(heading);
      // Sample only the known, fixed four-position AP layout. Other layouts
      // still require explicit HEX rows or manual entry.
      const viewport = page.getViewport({ scale: 1 });
      if (heading && labels[0]?.includes("AP SHADES 2025") &&
          labels[2]?.includes("shade entries") && Math.round(viewport.width) === 842 &&
          Math.round(viewport.height) === 595) {
        const samples = labels.flatMap((label, i) =>
          label.startsWith("Source page") ? [labels[i - 1]?.match(/^(.+) (L ?[0-9]{3}|[0-9][A-Z0-9]{3})$/)] : []);
        if (samples.length && samples.length <= 4 && samples.every(Boolean)) {
          const canvas = document.createElement("canvas");
          canvas.width = 842;
          canvas.height = 595;
          const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
          await page.render({ canvas, canvasContext: ctx, viewport }).promise;
          samples.forEach((m, i) => {
            const rgb = ctx.getImageData(219 + 400 * (i % 2), 180 + 237 * Math.floor(i / 2), 1, 1).data;
            const hex = Array.from(rgb.slice(0, 3), (v) => v.toString(16).padStart(2, "0")).join("");
            lines.push(m![1] + " | " + m![2].replace(" ", "") + " | #" + hex);
          });
          page.cleanup();
          continue;
        }
      }
      let line = "",
        lastY: number | undefined;
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const y = item.transform[5];
        if (lastY !== undefined && Math.abs(lastY - y) > 3 && line) {
          lines.push(line);
          line = "";
        }
        line += (line ? " " : "") + item.str;
        lastY = y;
        if (item.hasEOL) {
          lines.push(line);
          line = "";
          lastY = undefined;
        }
      }
      if (line) lines.push(line);
      page.cleanup();
    }
    return { text: lines.join("\n"), family: headings.size === 1 ? [...headings][0] : undefined };
  } finally {
    await task.destroy();
  }
}
