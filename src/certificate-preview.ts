/*
 * Both the server-rendered site and React use this element. Load PDF.js on
 * demand and paint pages without a browser PDF toolbar or download actions.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";

/* The published IGBC scan is sideways with no PDF rotation metadata. Match
 * only this file so replacements and other portrait originals stay upright. */
const sidewaysScan = "8f7f37be7118f3fce5d364e1568be87b";

if (typeof customElements !== "undefined" && !customElements.get("areva-certificate")) {
  customElements.define("areva-certificate", class extends HTMLElement {
    private controller?: AbortController;

    connectedCallback() {
      const url = this.dataset.src;
      if (!url) return;
      this.controller?.abort();
      const controller = this.controller = new AbortController();
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting || controller.signal.aborted) return;
        observer.disconnect();
        void this.loadPages(url, controller.signal);
      }, { rootMargin: "400px" });
      observer.observe(this);
      controller.signal.addEventListener("abort", () => observer.disconnect(), { once: true });
    }

    disconnectedCallback() {
      this.controller?.abort();
      this.replaceChildren();
    }

    private async loadPages(url: string, signal: AbortSignal) {
      const status = document.createElement("p");
      status.setAttribute("role", "status");
      status.textContent = "Loading certificate…";
      this.replaceChildren(status);
      try {
        const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        if (signal.aborted) return;
        GlobalWorkerOptions.workerSrc = worker.default;
        const task = getDocument({ url });
        signal.addEventListener("abort", () => void task.destroy(), { once: true });
        const pdf = await task.promise;
        if (signal.aborted) return;
        const rotation = pdf.fingerprints[0] === sidewaysScan ? 90 : 0;
        const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
        if (signal.aborted) return;
        // Reserve the height before rendering. Release offscreen bitmaps so
        // long PDFs and multiple certificates don't exhaust mobile memory.
        const observer = new IntersectionObserver((entries) => {
          for (const { target, isIntersecting } of entries) {
            const slot = target as HTMLElement;
            if (!isIntersecting) {
              slot.replaceChildren();
              continue;
            }
            const canvas = document.createElement("canvas");
            const index = Number(slot.dataset.page);
            canvas.setAttribute("role", "img");
            canvas.setAttribute("aria-label", this.getAttribute("aria-label") + ", page " + index + " of " + pdf.numPages);
            slot.replaceChildren(canvas);
            void this.paint(pdf, index, rotation, canvas).catch(() => {
              if (canvas.isConnected) this.showError();
            });
          }
        }, { rootMargin: "650px" });
        signal.addEventListener("abort", () => observer.disconnect(), { once: true });
        status.remove();
        for (let index = 1; index <= pdf.numPages; index++) {
          const slot = document.createElement("div");
          slot.dataset.page = String(index);
          slot.style.aspectRatio = rotation ? first.height + "/" + first.width : first.width + "/" + first.height;
          this.append(slot);
          observer.observe(slot);
        }
      } catch {
        if (!signal.aborted) this.showError();
      }
    }

    private async paint(pdf: PDFDocumentProxy, index: number, rotation: number, canvas: HTMLCanvasElement) {
      const page = await pdf.getPage(index);
      if (!canvas.isConnected) return;
      const angle = (page.rotate + rotation) % 360;
      const { width, height } = page.getViewport({ scale: 1, rotation: angle });
      canvas.parentElement!.style.aspectRatio = width + "/" + height;
      const scale = Math.min(2100 / width, 3000 / height, Math.sqrt(4e6 / (width * height)));
      const viewport = page.getViewport({ scale, rotation: angle });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      page.cleanup();
    }

    private showError() {
      this.controller?.abort();
      const status = document.createElement("p");
      status.setAttribute("role", "alert");
      status.textContent = "This certificate could not be displayed. ";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Try again";
      retry.onclick = () => this.connectedCallback();
      status.append(retry);
      this.replaceChildren(status);
    }
  });
}
