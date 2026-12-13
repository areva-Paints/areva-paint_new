/*
 * Lazy-load PDF.js so the catalogue stays light. Rendering in the dialog keeps keyboard
 * focus on the page even while reading the PDF on mobile or desktop.
 */
import { AnnotationEditorType, AnnotationMode, getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { EventBus, PDFLinkService, PDFViewer } from "pdfjs-dist/web/pdf_viewer.mjs";
import viewerCss from "pdfjs-dist/web/pdf_viewer.css?inline";

GlobalWorkerOptions.workerSrc = worker;

/*
 * Cancel PDF loading on close and isolate viewer styles from the surrounding product
 * page.
 */
export async function renderSpecifications(dialog: HTMLDialogElement, url: string, signal: AbortSignal) {
  const task = getDocument({ url });
  signal.addEventListener("abort", () => { void task.destroy(); }, { once: true });
  const pdf = await task.promise;
  if (signal.aborted) return;

  // Keep PDF.js's page, text and annotation styles separate from the site theme.
  const root = dialog.querySelector(".spec-pdf-body")!.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = viewerCss.replaceAll(":root", ":host");
  const container = document.createElement("div");
  container.style.cssText = "position:absolute;inset:0;overflow:auto;overscroll-behavior:contain";
  container.tabIndex = 0;
  container.setAttribute("role", "region");
  container.setAttribute("aria-label", "Product specification PDF");
  container.innerHTML = '<div class="pdfViewer"></div>';
  root.append(style, container);

  const eventBus = new EventBus();
  const linkService = new PDFLinkService({ eventBus });
  linkService.externalLinkEnabled = false;
  const options = {
    container, eventBus, linkService, abortSignal: signal,
    annotationEditorMode: AnnotationEditorType.DISABLE,
    annotationMode: AnnotationMode.ENABLE,
    enableAutoLinking: false,
    removePageBorders: true,
  };
  const viewer = new PDFViewer(options);
  linkService.setDocument(pdf);
  linkService.setViewer(viewer);
  signal.addEventListener("abort", () => viewer.setDocument(null), { once: true });

  const status = dialog.querySelector('[role="status"]')!;
  const tools = dialog.querySelector<HTMLElement>(".spec-pdf-tools div")!;
  const [out, fit, zoomIn] = tools.querySelectorAll("button");
  const fitWidth = () => { viewer.currentScaleValue = "page-width"; };
  const updatePage = () => { status.textContent = `Page ${viewer.currentPageNumber} of ${pdf.numPages}`; };
  eventBus.on("pagesinit", () => {
    fitWidth();
    updatePage();
    tools.hidden = false;
  });
  eventBus.on("pagechanging", updatePage);
  out.onclick = () => viewer.decreaseScale();
  fit.onclick = fitWidth;
  zoomIn.onclick = () => viewer.increaseScale();
  window.addEventListener("resize", () => {
    if (viewer.currentScaleValue === "page-width") fitWidth();
    viewer.update();
  }, { signal });
  viewer.setDocument(pdf);
  await viewer.pagesPromise;
}
