import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Card } from "./catalog";
import { FindDialog } from "./FindDialog";

const EDITABLE = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/** The Find dialog and the `/` key that opens it (not while typing or while another dialog is open). */
export function useFind(cards: readonly Card[]): { open: () => void; dialog: ReactNode } {
  const [isOpen, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  const open = useCallback(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(true);
  }, []);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "/" || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey)
        return;
      if (event.target instanceof Element && event.target.closest(EDITABLE)) return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      open();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const dialog = isOpen ? (
    <FindDialog
      cards={cards}
      onClose={() => {
        setOpen(false);
        opener.current?.focus({ preventScroll: true });
      }}
    />
  ) : null;
  return { open, dialog };
}
