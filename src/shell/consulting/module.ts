import { loaderUrl } from "./config";

/**
 * The desk's loader module (`/consulting/embed/v1.js`), imported once per page
 * and shared by the panel and the background count. A failed import is
 * forgotten, so the next caller tries again.
 */

export function importConsultingDesk(): Promise<unknown> {
  return import(/* @vite-ignore */ loaderUrl());
}

let shared: Promise<unknown> | null = null;

export function loadConsultingDesk(
  importer: () => Promise<unknown> = importConsultingDesk,
): Promise<unknown> {
  if (!shared) {
    const attempt = importer();
    shared = attempt;
    attempt.catch(() => {
      if (shared === attempt) shared = null;
    });
  }
  return shared;
}

export type DeskTheme = "light" | "dark" | "system";

/** The host page's theme, as the element understands it. */
export function currentTheme(root: HTMLElement = document.documentElement): DeskTheme {
  const t = root.getAttribute("data-theme");
  return t === "light" || t === "dark" ? t : "system";
}

export interface DeskMountOptions {
  apiBase: string;
  sessionUrl: string;
  clientId?: string;
  embedded: boolean;
  theme: DeskTheme;
  forcedColors: boolean;
  onError: (err: unknown) => void;
}

export interface DeskMountHandle {
  element?: Element;
  unmount(): void;
  setTheme(theme: DeskTheme, forcedColors?: boolean): void;
}

export interface DeskCount {
  date: string;
  count: number;
  overdue: number;
  gates: number;
}

export interface ConsultingDeskModule {
  mount(el: Element, opts: DeskMountOptions): DeskMountHandle;
  unmount(el?: Element): void;
  fetchCount?: (opts: { apiBase?: string; signal?: AbortSignal }) => Promise<DeskCount>;
}

export function isConsultingDeskModule(mod: unknown): mod is ConsultingDeskModule {
  const m = mod as Partial<ConsultingDeskModule> | null;
  return !!m && typeof m.mount === "function" && typeof m.unmount === "function";
}

/** For tests. */
export function resetConsultingDeskModule(): void {
  shared = null;
}
