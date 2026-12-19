/*
 * Both catalogues replace their product cards when the category changes. Delegate only
 * the PDF buttons. The original photo dialog handles other products.
 */
import "./certificate-preview";

if (typeof document !== "undefined") {
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("button[data-specification-pdf]");
    if (button?.dataset.specificationPdf) {
      void openSpecifications(button, button.dataset.specificationPdf);
    }
  });
}

/*
 * On the embedded site, let the host keep its floating controls behind the PDF.
 */
function notifyHost(open: boolean) {
  if (window.parent !== window && document.referrer) {
    window.parent.postMessage({ type: "areva:specifications", open }, new URL(document.referrer).origin);
  }
}

/*
 * Keep the user on the product page and release the viewer when the dialog closes.
 */
async function openSpecifications(button: HTMLButtonElement, url: string) {
  const dialog = document.createElement("dialog");
  dialog.className = "spec-pdf";
  dialog.setAttribute("aria-labelledby", "spec-pdf-title");
  dialog.innerHTML = `
    <div class="spec-pdf-head">
      <div id="spec-pdf-title"><span>Specifications</span><strong></strong></div>
      <button type="button" class="spec-pdf-cancel">Cancel</button>
      <button type="button" aria-label="Close specifications">×</button>
    </div>
    <div class="spec-pdf-tools">
      <span role="status">Loading PDF…</span>
      <div hidden>
        <button type="button" aria-label="Zoom out">−</button>
        <button type="button">Fit width</button>
        <button type="button" aria-label="Zoom in">+</button>
      </div>
    </div>
    <div class="spec-pdf-body"></div>`;
  dialog.querySelector("strong")!.textContent = button.dataset.productName ?? "";
  const controller = new AbortController();
  for (const close of dialog.querySelectorAll(".spec-pdf-head button")) {
    close.addEventListener("click", () => dialog.close());
  }
  // Native Escape, Cancel and × all follow the same cleanup path.
  dialog.addEventListener("close", () => {
    controller.abort();
    dialog.remove();
    notifyHost(false);
    button.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  notifyHost(true);

  try {
    const { renderSpecifications } = await import("./specification-viewer");
    if (dialog.open) await renderSpecifications(dialog, url + "?view=inline", controller.signal);
  } catch {
    if (!dialog.open) return;
    controller.abort();
    dialog.querySelector(".spec-pdf-tools div")!.setAttribute("hidden", "");
    dialog.querySelector('[role="status"]')!.textContent = "Could not load this PDF. Please try again.";
  }
}
