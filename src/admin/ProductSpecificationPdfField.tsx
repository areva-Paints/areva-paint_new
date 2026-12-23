import { readAdminResponse } from "./admin-response";
/*
 * Upload and stage one product-specific technical data sheet PDF.
 * The public URL is saved with the product in the normal CMS revision.
 */
import React, { useId, useState } from "react";
import { DOCUMENT_MAX_BYTES } from "../data/uploadLimits";
import { ExternalLink, FileText, Upload } from "lucide-react";

/* Keep the selected product PDF separate from shared warranty/document cards. */
export function ProductSpecificationPdfField({
  url,
  productName,
  onChange,
  onBusy,
}: {
  url: string;
  productName: string;
  onChange: (url: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(file?: File) {
    if (!file) return;
    if (
      file.size > DOCUMENT_MAX_BYTES ||
      !(file.type === "application/pdf" || (!file.type && /\.pdf$/i.test(file.name)))
    ) {
      setError("Choose a PDF up to 5 MB.");
      return;
    }
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error("The PDF could not be read."));
        reader.readAsDataURL(file.slice(0, file.size, "application/pdf"));
      });
      const response = await fetch("/api/admin/pdf-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data,
          originalName: file.name,
          section: "products",
        }),
      });
      const result = await readAdminResponse(response);
      if (!response.ok)
        throw Error(result.error || "The product PDF could not be uploaded.");
      onChange(result.url);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <section className="adm-product-technical" aria-label="Product specification PDF">
      <h3>Specifications</h3>
      <p className="adm-muted">
        Upload the technical data sheet for {productName || "this product"}.
        Customers can view it from the product details opened by “View specifications & photo”.
        PDF only · Up to 5 MB. The file is saved with this product when you save the product changes.
      </p>
      <div className="adm-row-actions">
        <label className="adm-upload" htmlFor={id}>
          <Upload size={16} />
          {busy ? "Uploading PDF…" : url ? "Replace specification PDF" : "Upload specification PDF"}
        </label>
        <input
          id={id}
          type="file"
          accept="application/pdf,.pdf"
          disabled={busy}
          aria-label="Upload product specification PDF"
          style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
          onChange={(event) => {
            void upload(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        {url && (
          <>
            <a className="adm-secondary" href={url + "?view=inline"} target="_blank" rel="noopener noreferrer">
              <FileText size={15} /> Preview uploaded PDF <ExternalLink size={13} />
            </a>
            <button type="button" className="adm-secondary" disabled={busy} onClick={() => onChange("")}>
              Remove PDF
            </button>
          </>
        )}
      </div>
      {url && <small className="adm-muted">A specification PDF is attached to this product.</small>}
      {error && <p className="adm-error" role="alert">{error}</p>}
    </section>
  );
}
