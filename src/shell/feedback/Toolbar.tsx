import { useEffect, useRef, type FocusEvent, type KeyboardEvent } from "react";
import { closeIcon, TOOLS } from "./tools";

export interface ToolbarProps {
  mode: string;
  toggles: ReadonlySet<string>;
  itemCount: number;
  /** One short line under the tools: saving, saved, a problem. */
  status: string;
  statusTone: "neutral" | "ok" | "warn";
  busy: boolean;
  onMode: (id: string) => void;
  onToggle: (id: string) => void;
  onDone: () => void;
  onLeave: () => void;
}

/**
 * The sticky feedback toolbar at the bottom of the screen: the tools from
 * tools.tsx, then Done and Leave. A WAI-ARIA toolbar: one Tab stop, arrow
 * keys (and Home/End) move between its buttons.
 */
export function Toolbar(props: ToolbarProps) {
  const { mode, toggles, itemCount, status, statusTone, busy, onMode, onToggle, onDone, onLeave } = props;
  const barRef = useRef<HTMLDivElement>(null);

  // Opening feedback mode puts focus on the selected tool.
  useEffect(() => {
    barRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }, []);

  function buttons(): HTMLButtonElement[] {
    return [...(barRef.current?.querySelectorAll<HTMLButtonElement>("button[data-fb-tool]") ?? [])];
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const all = buttons();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (at + 1) % all.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? (at - 1 + all.length) % all.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? all.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    all[next]?.focus();
  }

  // Roving tabindex: only the focused-or-selected button is in the Tab order.
  function onFocus(event: FocusEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.fbTool) return;
    for (const b of buttons()) b.tabIndex = b === target ? 0 : -1;
  }

  const tab = (id: string) => (id === mode ? 0 : -1);

  return (
    <div className="fb-dock" data-busy={busy || undefined}>
      <div
        ref={barRef}
        className="fb-toolbar"
        role="toolbar"
        aria-label="Live feedback"
        onKeyDown={onKeyDown}
        onFocus={onFocus}
      >
        {TOOLS.map((tool) => {
          const pressed = tool.kind === "mode" ? mode === tool.id : toggles.has(tool.id);
          return (
            <button
              key={tool.id}
              type="button"
              className="fb-tool"
              data-fb-tool={tool.id}
              data-kind={tool.kind}
              aria-pressed={pressed}
              title={tool.hint}
              tabIndex={tab(tool.id)}
              onClick={() => (tool.kind === "mode" ? onMode(tool.id) : onToggle(tool.id))}
            >
              {tool.icon}
              <span className="fb-tool__label">{tool.label}</span>
            </button>
          );
        })}
        <span className="fb-toolbar__sep" aria-hidden="true" />
        <button
          type="button"
          className="fb-tool fb-tool--done"
          data-fb-tool="done"
          tabIndex={-1}
          aria-haspopup="dialog"
          onClick={onDone}
        >
          <span className="fb-tool__label">Done</span>
          {itemCount > 0 && (
            <span className="fb-count num" aria-label={`${itemCount} ${itemCount === 1 ? "item" : "items"}`}>
              {itemCount}
            </span>
          )}
        </button>
        <button
          type="button"
          className="fb-tool fb-tool--leave"
          data-fb-tool="leave"
          tabIndex={-1}
          aria-label="Leave feedback mode (your draft stays)"
          title="Leave feedback mode (your draft stays)"
          onClick={onLeave}
        >
          {closeIcon}
        </button>
      </div>
      <p className="fb-status" data-tone={statusTone} role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
