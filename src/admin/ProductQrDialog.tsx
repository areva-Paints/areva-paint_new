/*
 * Preview, copy and download a saved product's permanent destination and QR artwork.
 * Private generation endpoints share the current admin session and never save QR files.
 */
import React, { useEffect, useRef, useState } from "react";
import { Copy, Download, ExternalLink, X } from "lucide-react";
import type { Product } from "../types";
import "./product-qr.css";

type QrDetails = {
  productId: string;
  name: string;
  url: string;
  configuredPublicUrl: boolean;
};

/* Generate artwork only for a saved product and release its temporary image URL when closed. */
export function ProductQrDialog({
  product,
  onClose,
  onSessionExpired,
}: {
  product: Product;
  onClose: () => void;
  onSessionExpired: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const urlInput = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [details, setDetails] = useState<QrDetails | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [downloading, setDownloading] = useState("");
  const [attempt, setAttempt] = useState(0);
  const endpoint =
    "/api/admin/products/" + encodeURIComponent(product.id) + "/qr";

  /* Surface authorization and generation failures before creating image/download URLs. */
  async function checkedFetch(path: string, signal: AbortSignal) {
    const response = await fetch(path, { cache: "no-store", signal });
    if (response.status === 401)
      onSessionExpired("Your admin session ended. Please sign in again.");
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw Error(body.error || "The product QR code could not be loaded.");
    }
    return response;
  }

  /* Cancel requests and revoke the preview when the product changes or the dialog closes. */
  useEffect(() => {
    dialog.current?.showModal();
    const controller = new AbortController();
    pending.current = controller;
    let previewUrl = "";
    setError("");
    setDetails(null);
    setPreview("");
    async function load() {
      try {
        const metadata = await checkedFetch(endpoint, controller.signal);
        const info: QrDetails = await metadata.json();
        const image = await checkedFetch(endpoint + ".svg", controller.signal);
        const blob = await image.blob();
        if (controller.signal.aborted) return;
        previewUrl = URL.createObjectURL(blob);
        setDetails(info);
        setPreview(previewUrl);
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [product.id, attempt]);

  /* Clipboard access can be unavailable on HTTP; retain a selectable manual-copy fallback. */
  async function copyLink() {
    if (!details) return;
    try {
      await navigator.clipboard.writeText(details.url);
      setNotice("Product link copied.");
    } catch {
      urlInput.current?.focus();
      urlInput.current?.select();
      setNotice(
        "The link is selected. Copy it using your device's copy command.",
      );
    }
  }

  /* Download only a successful protected image response, never a sign-in/error document. */
  async function download(format: "svg" | "png") {
    if (!details || !pending.current) return;
    setDownloading(format);
    setError("");
    const controller = pending.current;
    try {
      const response = await checkedFetch(
        endpoint + "." + format,
        controller.signal,
      );
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download =
        "areva-" + product.id.replace(/[^a-z0-9_-]/gi, "-") + "-qr." + format;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(format.toUpperCase() + " QR code downloaded.");
    } catch (cause) {
      if (!controller.signal.aborted) setError((cause as Error).message);
    } finally {
      if (!controller.signal.aborted) setDownloading("");
    }
  }

  return (
    <dialog
      className="adm-dialog adm-qr-dialog"
      ref={dialog}
      aria-labelledby="adm-qr-heading"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="adm-dialog-heading">
        <div>
          <span className="adm-eyebrow">PRODUCT QR CODE</span>
          <h2 id="adm-qr-heading">{details?.name || product.name}</h2>
        </div>
        <button
          type="button"
          className="adm-close"
          aria-label="Close QR code"
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      <div className="adm-dialog-body">
        {preview ? (
          <>
            <div className="adm-qr-preview">
              <img
                src={preview}
                width={256}
                height={256}
                alt={"QR code for " + details?.name}
              />
            </div>
            <div className="adm-qr-copy">
              <h3>Scan to open product details</h3>
              <p>
                This link always opens the latest saved details, specifications
                and published documents for this product.
              </p>
              <label htmlFor="adm-qr-url">Permanent product link</label>
              <input
                ref={urlInput}
                id="adm-qr-url"
                readOnly
                value={details?.url || ""}
                onFocus={(event) => event.currentTarget.select()}
              />
              <div className="adm-qr-actions">
                <button
                  type="button"
                  className="adm-secondary"
                  onClick={copyLink}
                >
                  <Copy size={16} />
                  Copy product link
                </button>
                <a
                  className="adm-secondary"
                  href={details?.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={16} />
                  Open product page
                </a>
              </div>
              <p className="adm-qr-print-note">
                Check the website address before printing. Keep this address and
                the product ID available for the lifetime of your packaging.
              </p>
              {!details?.configuredPublicUrl && (
                <p className="adm-qr-print-note">
                  Using this admin portal's website address. Your hosting
                  configuration can select your company domain instead.
                </p>
              )}
            </div>
          </>
        ) : !error ? (
          <p role="status">Preparing your product QR code…</p>
        ) : null}
        {error && (
          <div className="adm-qr-error" role="alert">
            <p>{error}</p>
            {!preview && (
              <button
                type="button"
                className="adm-secondary"
                onClick={() => setAttempt((value) => value + 1)}
              >
                Try again
              </button>
            )}
          </div>
        )}
        <p className="adm-qr-notice" role="status">
          {notice}
        </p>
      </div>
      <div className="adm-dialog-footer">
        <button
          type="button"
          className="adm-secondary"
          disabled={!preview || !!downloading}
          onClick={() => download("png")}
        >
          <Download size={16} />
          {downloading === "png" ? "Downloading…" : "Download PNG"}
        </button>
        <button
          type="button"
          className="adm-primary"
          disabled={!preview || !!downloading}
          onClick={() => download("svg")}
        >
          <Download size={16} />
          {downloading === "svg" ? "Downloading…" : "Download SVG for print"}
        </button>
      </div>
    </dialog>
  );
}
