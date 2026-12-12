/*
 * Search and filter the shared shade catalogue, then route shade selections into visualization or enquiry actions.
 */
import React, { useEffect, useState } from "react";
import type { ColorShade } from "../types";
import type { ShadeCard } from "../admin/content-types";
import {
  SHADE_FAMILIES,
  SHADE_TONES,
  filterShades,
  catalogueFamilies,
} from "../data/shadeFamilies";

interface FilterProps {
  shades: ColorShade[];
  family: string;
  tone: string;
  query: string;
  onFamily: (family: string) => void;
  onTone: (tone: string) => void;
  onQuery: (query: string) => void;
  legacy?: boolean;
  families?: { name: string; color: string }[];
  compact?: boolean;
}

/* Render the shared shade-library introduction. */
export function ColourCollectionHeading({ total }: { total: number }) {
  return (
    <div className="colour-collection-heading">
      <div>
        <p className="colour-collection-kicker">THE AREVA COLOUR COLLECTION</p>
        <h2 className="colour-collection-title">Explore the Colour Spectrum</h2>
        <p className="colour-collection-description">
          Browse by colour family, filter by tone and select a shade to preview.
        </p>
      </div>
      <strong className="colour-collection-count">
        {total} original shades
      </strong>
    </div>
  );
}
/* Expose shade-family, tone and search controls with a clear reset action. */
export function ShadeFilters({
  shades,
  family,
  tone,
  query,
  onFamily,
  onTone,
  onQuery,
  legacy,
  families = [...SHADE_FAMILIES],
  compact = false,
}: FilterProps) {
  return (
    <>
      <div className="shade-families" role="group" aria-label="Colour families">
        {[{ name: "All Shades", color: "#79218c" }, ...families].map((f) => (
          <button
            key={f.name}
            type="button"
            data-shade-family={f.name}
            aria-pressed={family === f.name}
            onClick={() => onFamily(f.name)}
          >
            <i style={{ backgroundColor: f.color }} aria-hidden="true" />
            {f.name}
          </button>
        ))}
      </div>
      <div className="shade-search-row">
        <input
          id={legacy ? "q" : undefined}
          className="shade-search"
          type="search"
          aria-label="Search shade name or code"
          placeholder="Search shade name or code…"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        <button
          type="button"
          data-shade-reset
          onClick={() => {
            onFamily("All Shades");
            onTone("All");
            onQuery("");
          }}
        >
          Reset filters
        </button>
      </div>
      <div className="shade-tones-panel" hidden={compact}>
        <h3 data-shade-family-heading>{family}</h3>
        <div className="shade-tones" role="group" aria-label="Shade tones">
          {["All", ...SHADE_TONES].map((t) => (
            <button
              type="button"
              key={t}
              data-shade-tone={t}
              aria-pressed={tone === t}
              onClick={() => onTone(t)}
            >
              {t} ({filterShades(shades, family, t, query).length})
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
/* Search and filter the shared shade catalogue, then route shade selections into visualization or enquiry actions. */
export function ShadeLibrary({
  shades,
  cards = [],
  onSelect,
  selectedHex = "",
  legacy = false,
  savedCodes = [],
  onToggleSave,
  visualizer = false,
  selectedCode,
  onSelectRecord,
}: {
  shades: ColorShade[];
  cards?: ShadeCard[];
  onSelect?: (hex: string, name: string) => void;
  selectedHex?: string;
  legacy?: boolean;
  savedCodes?: string[];
  onToggleSave?: (code: string) => void;
  visualizer?: boolean;
  selectedCode?: string;
  onSelectRecord?: (shade: ColorShade) => void;
}) {
  const [family, setFamily] = useState("All Shades"),
    [tone, setTone] = useState("All"),
    [query, setQuery] = useState("");
  const [limit, setLimit] = useState(36);
  const [picked, setPicked] = useState("");
  const selected = shades.find((s) => s.code === (selectedCode || picked));
  const families = catalogueFamilies(shades, cards);
  useEffect(() => setLimit(36), [family, tone, query]);
  const activeFamily =
    family === "All Shades" || families.some((f) => f.name === family)
      ? family
      : "All Shades";
  useEffect(() => {
    if (family !== activeFamily) setFamily(activeFamily);
  }, [family, activeFamily]);
  const filtered = filterShades(shades, activeFamily, tone, query);
  const pdfs = cards.filter(
    (c) =>
      (activeFamily === "All Shades" ||
        c.family === activeFamily ||
        (!visualizer && (!c.family || c.family === "All Shades"))) &&
      (tone === "All" || !c.tones?.length || c.tones.some((t) => t === tone)),
  );
  return (
    <div
      className="shade-library"
      data-shade-library
      data-visualizer-palette={visualizer || undefined}
      aria-label="Colour shade library"
    >
      <div className="shade-controls">
        {visualizer && (
          <h3 className="shade-palette-title">Find your colour</h3>
        )}
        <ShadeFilters
          shades={shades}
          family={activeFamily}
          tone={tone}
          query={query}
          onFamily={(value) => {
            setFamily(value);
            setTone("All");
          }}
          onTone={setTone}
          onQuery={setQuery}
          legacy={legacy}
          families={families}
          compact={visualizer}
        />
        <p className="shade-result-count" role="status" data-shade-count>
          {filtered.length} shades found
        </p>
        <div className="shade-picked" aria-live="polite" hidden={!selected}>
          {selected && <><i style={{ backgroundColor: selected.hex }} />{selected.name} · {selected.printedCode || selected.code} · {selected.hex}</>}
        </div>
      </div>
      <details className="shade-pdfs" data-shade-pdfs hidden={!pdfs.length}>
        <summary>Download shade cards ({pdfs.length})</summary>
        {pdfs.map((c) => (
          <a
            key={c.id}
            data-shade-pdf-family={c.family || "All Shades"}
            data-shade-pdf-tones={JSON.stringify(c.tones || [])}
            href={c.url}
            download
          >
            {c.title} <span>PDF · {c.family || "All Shades"}</span>
          </a>
        ))}
      </details>
      <div className="shade-swatch-grid" id={legacy ? "sw" : undefined}>
        {filtered.slice(0, limit).map((s, i) => (
          <div className="shade-tile" key={s.code}>
            <button
              type="button"
              className="shade-swatch"
              data-c={legacy ? shades.indexOf(s) : undefined}
              data-shade-code={s.code}
              data-shade-family-name={s.family}
              aria-pressed={
                selectedCode !== undefined || picked
                  ? (selectedCode || picked) === s.code
                  : selectedHex.toLowerCase() === s.hex.toLowerCase()
              }
              aria-label={`Apply ${s.name} (${s.printedCode || s.code})`}
              onClick={() => {
                setPicked(s.code);
                onSelectRecord?.(s);
                onSelect?.(s.hex, s.name);
              }}
            >
              <span className="shade-chip" style={{ backgroundColor: s.hex }} />
              <strong>{s.name}</strong>
              <small>{s.printedCode || s.code}</small>
            </button>
            {((legacy && !visualizer) || onToggleSave) && (
              <button
                className="shade-save"
                type="button"
                data-h={i}
                aria-label={`Save ${s.name}`}
                aria-pressed={savedCodes.includes(s.code)}
                onClick={() => onToggleSave?.(s.code)}
              >
                {savedCodes.includes(s.code) ? "♥" : "♡"}
              </button>
            )}
          </div>
        ))}
      </div>
      <button type="button" className="shade-more" hidden={filtered.length <= limit}
        onClick={() => setLimit(limit + 36)}>Show more shades</button>
      {!filtered.length && (
        <p className="shade-empty">
          No shades match these filters. Try another family or reset the
          filters.
        </p>
      )}
      <p className="shade-disclaimer">
        Screen colours are a guide. Confirm your choice with a physical shade
        card.
      </p>
    </div>
  );
}
