/**
 * The saved resume, in this browser only. Every read and write is wrapped:
 * storage may be blocked (private windows, strict settings) and the page must
 * still work without it.
 */
export const RESUME_KEY = "commons.resume-tailor.resume";

export function loadResume(): string {
  try {
    return window.localStorage.getItem(RESUME_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Saves (or removes, when empty). Returns false if the browser refused. */
export function saveResume(text: string): boolean {
  try {
    if (text) window.localStorage.setItem(RESUME_KEY, text);
    else window.localStorage.removeItem(RESUME_KEY);
    return true;
  } catch {
    return false;
  }
}

export function clearResume(): boolean {
  try {
    window.localStorage.removeItem(RESUME_KEY);
    return true;
  } catch {
    return false;
  }
}
