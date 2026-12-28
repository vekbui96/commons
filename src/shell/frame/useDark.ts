import { useSyncExternalStore } from "react";

const query = () => window.matchMedia?.("(prefers-color-scheme: dark)");

function subscribe(onChange: () => void): () => void {
  const media = query();
  const root = new MutationObserver(onChange);
  root.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  media?.addEventListener("change", onChange);
  return () => {
    root.disconnect();
    media?.removeEventListener("change", onChange);
  };
}

function isDark(): boolean {
  const chosen = document.documentElement.getAttribute("data-theme");
  return chosen === "light" || chosen === "dark" ? chosen === "dark" : Boolean(query()?.matches);
}

/** Whether the page is dark now: the visitor's choice (src/ui/theme.ts), else the system's. */
export function useDark(): boolean {
  return useSyncExternalStore(subscribe, isDark);
}
