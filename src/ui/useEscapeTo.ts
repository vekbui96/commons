import { useEffect } from "react";
import { useNavigate } from "react-router";

const EDITABLE = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/** Esc goes to `to`. Inside a text field it first leaves the field. */
export function useEscapeTo(to: string): void {
  const navigate = useNavigate();
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest(EDITABLE)) {
        target.blur();
        return;
      }
      navigate(to);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, to]);
}
