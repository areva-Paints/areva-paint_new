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

    private openViewer(url: string) {
      const label = this.getAttribute("aria-label") || "Certificate";
      const dialog = document.createElement("dialog");
      dialog.className = "cd-viewer";
      dialog.setAttribute("aria-label", label);
      const bar = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = label;
      const close = document.createElement("button");
      close.type = "button";
      close.textContent = "Close ×";
      close.onclick = () => dialog.close();
      const zoom = document.createElement("button");
      zoom.type = "button";
      zoom.textContent = "Zoom in";
      zoom.onclick = () => {
        const enlarged = pages.classList.toggle("cd-zoomed");
        zoom.textContent = enlarged ? "Fit page" : "Zoom in";
      };
      bar.append(title, zoom, close);
      const pages = document.createElement("areva-certificate");
      pages.dataset.full = "";
      pages.dataset.src = url;
      pages.setAttribute("aria-label", label);
      dialog.append(bar, pages);
      dialog.onclick = (event) => {
        if (event.target === dialog) dialog.close();
      };
      const cleanup = () => dialog.remove();
      this.controller?.signal.addEventListener("abort", cleanup, { once: true });
      dialog.onclose = () => {
        this.controller?.signal.removeEventListener("abort", cleanup);
        cleanup();
      };
      document.body.append(dialog);
      dialog.showModal();
    }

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
        const full = this.hasAttribute("data-full");
        if (!full) {
          const expand = document.createElement("button");
          expand.type = "button";
          expand.className = "cd-expand";
          expand.setAttribute("aria-haspopup", "dialog");
          expand.setAttribute("aria-label", "Enlarge " + this.getAttribute("aria-label"));
          expand.textContent = pdf.numPages > 1 ? "Enlarge · " + pdf.numPages + " pages" : "Enlarge";
          expand.onclick = () => this.openViewer(url);
          this.append(expand);
        }
        for (let index = 1; index <= (full ? pdf.numPages : 1); index++) {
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
      const scale = this.hasAttribute("data-full")
        ? Math.min(2100 / width, 3000 / height, Math.sqrt(4e6 / (width * height)))
        : Math.min(960 / width, 800 / height);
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
