import React, { useRef } from "react";
import type { ColorShade } from "../types";
import type { ShadeCard } from "../admin/content-types";
import { ShadeLibrary } from "./ShadeLibrary";

/* The palette stays mounted so closing it preserves filters and the painter. */
export function VisualizerPicker({
  shades, cards, legacy, selectedCode, onSelect, children,
}: {
  shades: ColorShade[];
  cards: ShadeCard[];
  legacy?: boolean;
  selectedCode?: string;
  onSelect?: (shade: ColorShade) => void;
  children?: React.ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = shades.find((s) => s.code === selectedCode);
  return (
    <>
      <div className="ap-picker-bar" ref={bar}>
        <button type="button" className="ap-picker-open" aria-haspopup="dialog"
          onClick={() => dialog.current?.showModal()}>
          <i aria-hidden="true" />Find your colour
        </button>
        <span className="ap-picker-current" role="status">
          {selected ? <><i style={{ backgroundColor: selected.hex }} />{selected.name} · {selected.printedCode || selected.code}</> : "Choose a shade to start painting"}
        </span>
      </div>
      <dialog className="colour-shade-panel" aria-label="Find your colour" ref={dialog}>
        <div className="ap-picker-heading">
          <h3>Find your colour</h3>
          <button type="button" className="ap-picker-close" aria-label="Close colour picker"
            onClick={() => dialog.current?.close()}>×</button>
        </div>
        {children}
        <ShadeLibrary shades={shades} cards={cards} visualizer legacy={legacy}
          selectedCode={selectedCode}
          onSelectRecord={(record) => {
            onSelect?.(record);
            dialog.current?.close();
            bar.current?.scrollIntoView({ block: "start", behavior: "instant" });
          }} />
      </dialog>
    </>
  );
}
