import { readAdminResponse } from "./admin-response";
/*
 * Manage individual shades and preview text/PDF imports before applying them to the CMS draft.
 * Imports retain explicit family and tone metadata.
 */
import { ShadeFilters, ShadeLibrary } from '../components/ShadeLibrary';
import '../../public/assets/shade-library.css';
import { ShadeMetadataFields } from './ShadeMetadataFields';
import { libraryCards, libraryShades } from "../data/shadeCards2025";
import { catalogueFamilies, filterShades, type ShadeFamily, type ShadeTone } from '../data/shadeFamilies';
import { AdminUpdated } from "./ActivityHistory";
import React, { useId, useRef, useState } from "react";
import {
  Plus,
  Upload,
  Search,
  Pencil,
  Trash2,
  FileText,
  Download,
  Check,
  X,
} from "lucide-react";
import type { ColorShade } from "../types";
import type { SiteContent } from "./content-types";
import { parseColourRows } from "./colour-import";
/* Create an empty manual shade draft with explicit metadata defaults. */
const blank = (): ColorShade => ({
  name: "",
  code: "",
  hex: "#6C4CF5",
  family: "Classic Neutrals",
  tones: [],
  goesWellWith: [],
});
/* Manage individual shades and preview text/PDF imports before applying them to the CMS draft. */
export function ColourManager({
  content,
  onChange,
  onBusy,
}: {
  content: SiteContent;
  onChange: (c: SiteContent) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [family, setFamily] = useState("All Shades"), [tone, setTone] = useState("All"),
    [uploadFamily, setUploadFamily] = useState<ShadeFamily | "All Shades">("All Shades"), [uploadTones, setUploadTones] = useState<ShadeTone[]>([]),
    [importFamily, setImportFamily] = useState<ShadeFamily>("Warm Neutrals"), [importTones, setImportTones] = useState<ShadeTone[]>([]);
  const [limit, setLimit] = useState(24);
  const uploadPanel = useRef<HTMLElement>(null);
  const [query, setQuery] = useState(""),
    [editing, setEditing] = useState<ColorShade | null>(null),
    [original, setOriginal] = useState<string | null>(null),
    [text, setText] = useState(""),
    [candidates, setCandidates] = useState<ColorShade[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    prefix = useId(),
    latest = useRef(content);
  latest.current = content;
  /* Initialize an isolated editor draft from the selected record before showing its dialog. */
  function open(colour?: ColorShade) {
    setEditing(colour ? { ...colour, tones: [...(colour.tones || [])] } : { ...blank(), family: family === "All Shades" ? importFamily : family as ShadeFamily });
    setOriginal(colour?.code ?? null);
    setError("");
    dialog.current?.showModal();
  }
  /* Clear the active shade editor and import preview. */
  function close() {
    dialog.current?.close();
    setEditing(null);
    setError("");
  }
  /* Validate a shade and apply it to the staged CMS palette. */
  function apply(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const next = {
      ...editing,
      name: editing.name.trim(),
      code: editing.code.trim().toUpperCase(),
      hex: editing.hex.toUpperCase(),
      printedCode: editing.code === original ? editing.printedCode : undefined,
    };
    if (!next.name || !next.code || !/^#[0-9A-F]{6}$/.test(next.hex)) {
      setError("Enter a colour name, code and six-digit HEX value.");
      return;
    }
    if (
      content.colours.some(
        (c) => c.code !== original && c.code.toUpperCase() === next.code,
      )
    ) {
      setError("That colour code already exists. Choose a different code.");
      return;
    }
    onChange({
      ...content,
      colours: original
        ? content.colours.map((c) => (c.code === original ? next : c))
        : [...content.colours, next],
    });
    close();
  }
  /* Parse import text into editable rows before any palette changes. */
  function preview(value = text, selectedFamily = importFamily, selectedTones = importTones) {
    try {
      const result = parseColourRows(value, { family: selectedFamily, tones: selectedTones });
      setCandidates(result.colours);
      setNotice(
        `${result.colours.length} colour rows found${result.rejected ? `; ${result.rejected} lines could not be read` : ""}. Review before adding.`,
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  /* Apply only accepted import rows and preserve duplicate/error feedback. */
  function importColours() {
    const codes = new Set(content.colours.map((c) => c.code.toUpperCase())),
      unique: ColorShade[] = [];
    for (const c of candidates) {
      if (!codes.has(c.code.toUpperCase())) {
        unique.push({
          ...c,
          name: c.name.trim(),
          code: c.code.trim().toUpperCase(),
        });
        codes.add(c.code.toUpperCase());
      }
    }
    if (content.colours.length + unique.length > 5000) {
      setError("The palette can contain up to 5,000 colours.");
      return;
    }
    onChange({ ...content, colours: [...content.colours, ...unique] });
    setNotice(
      `${unique.length} colours added to the workspace. ${candidates.length - unique.length} duplicate codes skipped. Save changes to publish.`,
    );
    setCandidates([]);
    setText("");
  }
  /* Upload the reference PDF and extract bounded text for the import preview. */
  async function uploadPdf(file?: File) {
    if (!file) return;
    if (
      file.size > 5 * 1024 * 1024 ||
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Choose a PDF up to 5 MB.");
      return;
    }
    if (content.shadeCards.length >= 50) {
      setError("Keep up to 50 PDF shade cards.");
      return;
    }
    const pdfFamily = uploadFamily, pdfTones = [...uploadTones];
    const rowFamily = pdfFamily === "All Shades" ? importFamily : pdfFamily;
    setImportFamily(rowFamily); setImportTones(pdfTones);
    setBusy(true);
    onBusy(true);
    setError("");
    setCandidates([]);
    setText("");
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = reject;
        r.readAsDataURL(new Blob([file], { type: "application/pdf" }));
      });
      const r = await fetch("/api/admin/pdf-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data,
          originalName: file.name,
          section: "shadeCards",
        }),
      });
      const result = await readAdminResponse(r);
      if (!r.ok) throw Error(result.error || "PDF upload failed.");
      let detectedFamily: ShadeFamily | undefined;
      setNotice("Reading PDF for the import preview…");
      try {
        const { readPdfText } = await import("./pdf-import");
        const parsed = await readPdfText(file);
        detectedFamily = parsed.family;
        const selected = pdfFamily === "All Shades" && detectedFamily ? detectedFamily : rowFamily;
        setImportFamily(selected);
        const value = parsed.text.slice(0, 250000);
        setText(value);
        preview(value, selected, pdfTones);
        if (parsed.text.length > value.length)
          setNotice("Preview limited to 250,000 characters. Split larger files to import the rest.");
        else if (!parseColourRows(value).colours.length)
          setNotice("PDF attached. Add individual colours or paste rows below.");
      } catch {
        setNotice("PDF attached. Preview unavailable. Add individual colours or paste rows below.");
      }
      onChange({
        ...latest.current,
        shadeCards: [
          ...latest.current.shadeCards,
          {
            id: crypto.randomUUID(),
            title:
              file.name.replace(/\.pdf$/i, "").slice(0, 150) || "Shade card",
            url: result.url,
            family: pdfFamily === "All Shades" && detectedFamily ? detectedFamily : pdfFamily,
            tones: pdfTones,
          },
        ],
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  const savedCodes = new Set(content.colours.map((c) => c.code.toUpperCase()));
  const missing = libraryShades.filter((c) => !savedCodes.has(c.code));
  const missingCards = libraryCards.filter((card) => !content.shadeCards.some(
    (c) => c.url === card.url || c.id === card.id,
  ));
  const shown = content.colours.filter((c) => c.published !== false);
  const filtered = filterShades(content.colours, family, tone, query);
  const mainPagePreview = [
    ...shown,
    ...candidates.filter((candidate) => !content.colours.some((saved) => saved.code.toUpperCase() === candidate.code.toUpperCase())),
  ];
  return (
    <div className="adm-colour-manager">
      <div className="adm-panel">
        <div className="adm-panel-toolbar">
          <div>
            <h2>Colour library</h2>
            <small>
              {shown.length} of {content.colours.length} colours selected for the website · Save changes to publish
            </small>
          </div>
          <button className="adm-secondary" onClick={() => {
            if (!busy) setUploadFamily(family as ShadeFamily | "All Shades");
            uploadPanel.current?.scrollIntoView({block: "start"});
          }}>PDF shade cards ({content.shadeCards.length})</button>
          <button
            className="adm-primary"
            disabled={busy}
            onClick={() => open()}
          >
            <Plus size={17} />
            Add colour
          </button>
        </div>
        {(missing.length > 0 || missingCards.length > 0) && (
          <button className="adm-secondary" disabled={busy || content.colours.length + missing.length > 5000 || content.shadeCards.length + missingCards.length > 50}
            onClick={() => onChange({ ...content, colours: [...content.colours, ...missing], shadeCards: [...content.shadeCards, ...missingCards] })}>
            Add missing AP 2025 shades ({missing.length}) and PDFs ({missingCards.length})
          </button>
        )}
        <div className="adm-colour-tools">
          <ShadeFilters shades={content.colours} families={catalogueFamilies(content.colours, content.shadeCards)}
            family={family} tone={tone} query={query}
            onFamily={value => { setFamily(value); setTone("All"); setLimit(24); }}
            onTone={value => { setTone(value); setLimit(24); }}
            onQuery={value => { setQuery(value); setLimit(24); }} />
          <small>{filtered.length} matching shades · Hiding a shade leaves the original PDF unchanged.</small>
        </div>
        <div className="adm-colour-grid">
          {filtered.slice(0, limit).map((c) => (
            <article className="adm-colour-card" key={c.code}>
              <div
                className="adm-colour-swatch"
                style={{ backgroundColor: c.hex }}
              />
              <div>
                <strong>{c.name}</strong>
                <AdminUpdated section="colours" id={c.code} />
                <small>
                  {c.printedCode || c.code} · {c.hex}
                </small>
                <small>{c.family}{c.tones?.length ? ` · ${c.tones.join(", ")}` : ""}</small>
                <label className="adm-shade-visibility">
                  <input type="checkbox" checked={c.published !== false}
                    aria-label={"Show " + c.name + " on website"}
                    disabled={busy || (shown.length === 1 && c.published !== false)}
                    onChange={(event) => onChange({ ...content, colours: content.colours.map(
                      (shade) => shade === c ? { ...shade, published: event.target.checked } : shade,
                    ) })} />
                  Show on website
                </label>
                <div className="adm-row-actions">
                  <button
                    disabled={busy}
                    aria-label={"Edit " + c.code}
                    onClick={() => open(c)}
                  >
                    <Pencil size={14} />
                    Edit
                  </button>
                  <button
                    disabled={busy || (shown.length === 1 && c.published !== false)}
                    aria-label={"Remove " + c.code}
                    onClick={() => {
                      if (confirm(`Remove ${c.name} (${c.code})?`))
                        onChange({
                          ...content,
                          colours: content.colours.filter(
                            (x) => x.code !== c.code,
                          ),
                        });
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
        {filtered.length > limit && (
          <button className="adm-secondary" onClick={() => setLimit(limit + 24)}>Show more shades ({filtered.length - limit} remaining)</button>
        )}
        {!filtered.length && (
          <p className="adm-empty">No colours match this name or code.</p>
        )}
      </div>
      <section className="adm-panel" ref={uploadPanel}>
        <div className="adm-panel-toolbar">
          <div>
            <h2>Upload a PDF shade card</h2>
            <small>
              Keep a soft copy and preview colour rows before importing.
            </small>
          </div>
          <label className="adm-upload">
            <Upload size={16} />
            {busy ? "Reading PDF…" : "Upload PDF"}
            <input
              aria-label="Upload PDF shade card"
              type="file"
              accept="application/pdf,.pdf"
              disabled={busy}
              onChange={(e) => {
                void uploadPdf(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <div className="adm-colour-tools">
          <ShadeMetadataFields family={uploadFamily} tones={uploadTones} allowAll label="PDF upload" disabled={busy} onChange={(f, t) => { setUploadFamily(f); setUploadTones(t); }} />
          <p className="adm-muted">
            Upload a single page or a PDF up to 5 MB. Preview up to 50 pages of AP Shades 2025 swatches or rows with a name, code and HEX.
            With All Shades selected, a recognised heading sets the family. Review sampled colours before adding. For scans, use Add colour.
          </p>
          <details className="adm-card-list">
            <summary>Manage PDF titles and families ({content.shadeCards.length})</summary>
            {content.shadeCards.map((card) => (
            <div className="adm-pdf-row" key={card.id}>
              <FileText size={20} />
              <input
                aria-label={"PDF title " + card.title}
                maxLength={150}
                value={card.title}
                disabled={busy}
                onChange={(e) =>
                  onChange({
                    ...content,
                    shadeCards: content.shadeCards.map((x) =>
                      x.id === card.id ? { ...x, title: e.target.value } : x,
                    ),
                  })
                }
              />
              <ShadeMetadataFields family={card.family || "All Shades"} tones={card.tones} allowAll label={card.title} disabled={busy} onChange={(family, tones) => onChange({ ...content, shadeCards: content.shadeCards.map(c => c.id === card.id ? { ...c, family, tones } : c) })} />
              <AdminUpdated section="shadeCards" id={card.id} />
              <a href={card.url} download aria-label={"Download " + card.title}>
                <Download size={17} />
              </a>
              <button
                disabled={busy}
                aria-label={"Remove PDF " + card.title}
                onClick={() => {
                  if (confirm("Remove this PDF shade card from the website?"))
                    onChange({
                      ...content,
                      shadeCards: content.shadeCards.filter(
                        (x) => x.id !== card.id,
                      ),
                    });
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          </details>
          <ShadeMetadataFields family={importFamily} tones={importTones} label="Import defaults" disabled={busy} onChange={(f, t) => { setImportFamily(f as ShadeFamily); setImportTones(t); setCandidates([]); }} />
          <label className="adm-field">
            <span>Colour rows from PDF or pasted text</span>
            <textarea
              aria-label="Colour import rows"
              rows={5}
              maxLength={250000}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setCandidates([]);
              }}
              placeholder={
                "Coastal Mist | AR901 | #B3CCD5\nWarm Ivory | AR902 | #F5E9D0"
              }
            />
            <small>
              One colour per line: Name | Code | #HEX. Optional columns: | Family | Warm+Light. Rows without metadata use the import defaults above.
            </small>
          </label>
          <button
            className="adm-secondary"
            disabled={busy || !text.trim()}
            onClick={() => preview()}
          >
            Preview colour rows
          </button>
          {candidates.length > 0 && (
            <>
              <details className="adm-main-palette-preview">
                <summary>Preview how these shades will look on the main page</summary>
                <p className="adm-muted">This uses the same searchable shade cards and colour-family filters as the public “Find your colour” palette. New shades appear here before you publish them.</p>
                <ShadeLibrary shades={mainPagePreview} visualizer />
              </details>
              <div className="adm-import-preview">
                {candidates.map((c, i) => (
                  <div className="adm-pdf-row" key={i}>
                    <span
                      style={{
                        background: c.hex,
                        width: 24,
                        height: 24,
                        borderRadius: 5,
                        flexShrink: 0,
                      }}
                    />
                    <input
                      aria-label={`Import colour name ${i + 1}`}
                      value={c.name}
                      onChange={(e) =>
                        setCandidates(
                          candidates.map((x, n) =>
                            n === i ? { ...x, name: e.target.value } : x,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label={`Import colour code ${i + 1}`}
                      value={c.code}
                      onChange={(e) =>
                        setCandidates(
                          candidates.map((x, n) =>
                            n === i
                              ? { ...x, code: e.target.value.toUpperCase() }
                              : x,
                          ),
                        )
                      }
                    />
                    <code>{c.hex}</code>
                    <ShadeMetadataFields family={c.family} tones={c.tones} label={`Import row ${i + 1}`} onChange={(family, tones) => setCandidates(candidates.map((x, n) => n === i ? { ...x, family: family as ShadeFamily, tones } : x))} />
                    <button
                      aria-label={`Skip import row ${i + 1}`}
                      onClick={() =>
                        setCandidates(candidates.filter((_, n) => n !== i))
                      }
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="adm-primary"
                disabled={
                  busy ||
                  candidates.some(
                    (c) =>
                      !c.name.trim() ||
                      c.name.length > 150 ||
                      !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/.test(c.code),
                  )
                }
                onClick={importColours}
              >
                <Check size={17} />
                Add reviewed colours
              </button>
            </>
          )}
        </div>
      </section>
      {notice && (
        <p className="adm-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="adm-error" role="alert">
          {error}
        </p>
      )}
      <dialog
        className="adm-dialog"
        ref={dialog}
        onCancel={() => {
          setEditing(null);
          setError("");
        }}
      >
        <form onSubmit={apply}>
          <div className="adm-dialog-heading">
            <h2>{original ? "Edit colour" : "Add colour"}</h2>
            <button
              type="button"
              className="adm-close"
              aria-label="Close colour editor"
              onClick={close}
            >
              <X />
            </button>
          </div>
          {editing && (
            <div className="adm-dialog-body">
              <label className="adm-field" htmlFor={prefix + "name"}>
                Colour name
                <input
                  id={prefix + "name"}
                  required
                  maxLength={150}
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                />
              </label>
              <label className="adm-field" htmlFor={prefix + "code"}>
                Colour code
                <input
                  id={prefix + "code"}
                  required
                  maxLength={40}
                  pattern="[A-Za-z0-9][A-Za-z0-9 _\-]*"
                  value={editing.code}
                  onChange={(e) =>
                    setEditing({ ...editing, code: e.target.value })
                  }
                />
              </label>
              <div className="adm-form-grid">
                <label className="adm-field" htmlFor={prefix + "hex"}>
                  HEX value
                  <input
                    id={prefix + "hex"}
                    required
                    pattern="#[a-fA-F0-9]{6}"
                    value={editing.hex}
                    onChange={(e) =>
                      setEditing({ ...editing, hex: e.target.value })
                    }
                  />
                </label>
                <label className="adm-field" htmlFor={prefix + "picker"}>
                  Colour picker
                  <input
                    id={prefix + "picker"}
                    type="color"
                    value={
                      /^#[a-f0-9]{6}$/i.test(editing.hex)
                        ? editing.hex
                        : "#000000"
                    }
                    onChange={(e) =>
                      setEditing({ ...editing, hex: e.target.value })
                    }
                  />
                </label>
              </div>
              <ShadeMetadataFields family={editing.family} tones={editing.tones} onChange={(family, tones) => setEditing({ ...editing, family: family as ShadeFamily, tones })} />
              {error && (
                <p role="alert" className="adm-error">
                  {error}
                </p>
              )}
            </div>
          )}
          <div className="adm-dialog-footer">
            <button type="button" className="adm-secondary" onClick={close}>
              Cancel
            </button>
            <button className="adm-primary">Apply to workspace</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
