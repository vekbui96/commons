import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { boxFrom, MIN_BOX, type Box } from "./capture";

export interface SelectLayerProps {
  busy: boolean;
  /** A box in viewport pixels. */
  onSelect: (box: Box) => void;
  onCancel: () => void;
  /** What Escape does, for screen readers (default: back to Mouse). */
  cancelLabel?: string;
}

/**
 * The Screenshot tool: a clear layer over the page. Drag a box to capture it;
 * Enter (or Space) captures the whole screen; Escape goes back to Mouse.
 */
export function SelectLayer({
  busy,
  onSelect,
  onCancel,
  cancelLabel = "goes back to Mouse",
}: SelectLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    layerRef.current?.focus({ preventScroll: true });
  }, []);

  function down(event: PointerEvent<HTMLDivElement>) {
    if (busy || event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    start.current = { x: event.clientX, y: event.clientY };
    setBox({ x: event.clientX, y: event.clientY, width: 0, height: 0 });
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    setBox(boxFrom(start.current.x, start.current.y, event.clientX, event.clientY));
  }

  function up(event: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    const picked = boxFrom(start.current.x, start.current.y, event.clientX, event.clientY);
    start.current = null;
    setBox(null);
    if (picked.width >= MIN_BOX && picked.height >= MIN_BOX) onSelect(picked);
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (busy) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect({ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight });
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  }

  return (
    <div
      ref={layerRef}
      className="fb-select"
      role="application"
      aria-label={`Screenshot: drag a box over the page. Enter captures the whole screen, Escape ${cancelLabel}.`}
      aria-busy={busy}
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        start.current = null;
        setBox(null);
      }}
      onKeyDown={key}
    >
      {box && (
        <div
          className="fb-select__box"
          style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
