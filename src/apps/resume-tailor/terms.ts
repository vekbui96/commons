/**
 * Turning a word or phrase into a safe, alias-aware, case-insensitive search.
 * Pure helpers shared by the extractor, the matcher and the draft builder.
 */

export interface Hit {
  index: number;
  /** The text exactly as written where it was found. */
  surface: string;
}

const ESCAPE = /[.*+?^${}()|[\]\\/]/g;

/** Characters that may not touch a term on either side (so "Java" never matches "JavaScript"). */
const WORD = "A-Za-z0-9+#";

/** The regex source for one term: escaped, flexible spaces and hyphens, optional plural. */
export function termSource(term: string, plural = true): string {
  const body = term
    .trim()
    .replace(ESCAPE, "\\$&")
    .replace(/[\s-]+/g, "[\\s-]+");
  const ending = plural && /[A-Za-z]$/.test(term) ? "(?:s|es)?" : "";
  return `(?<![${WORD}.])${body}${ending}(?![${WORD}]|\\.[A-Za-z0-9])`;
}

/** One compiled matcher for a set of terms; `exact` terms keep their case ("Go", "React"). */
export interface Matcher {
  loose: RegExp | null;
  exact: RegExp | null;
}

function alternation(terms: string[], flags: string, plural: boolean): RegExp | null {
  if (terms.length === 0) return null;
  const sorted = [...new Set(terms)].sort((a, b) => b.length - a.length);
  return new RegExp(sorted.map((term) => termSource(term, plural)).join("|"), flags);
}

export function compileMatcher(loose: string[], exact: string[] = []): Matcher {
  // Exact terms are short everyday words: no plural, so "Go" never matches "Goes".
  return { loose: alternation(loose, "gi", true), exact: alternation(exact, "g", false) };
}

/** Every place the matcher hits in `text`, in order, without overlaps. */
export function findHits(text: string, matcher: Matcher): Hit[] {
  const hits: Hit[] = [];
  for (const re of [matcher.loose, matcher.exact]) {
    if (!re) continue;
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) hits.push({ index: m.index ?? 0, surface: m[0] });
  }
  hits.sort((a, b) => a.index - b.index);
  return hits.filter((hit, i) => i === 0 || hit.index >= hits[i - 1].index + hits[i - 1].surface.length);
}

/** Collapse runs of whitespace and trim. */
export function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Line number (0-based) of each character offset, for a text split on "\n". */
export function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  return starts;
}

export function lineOf(starts: number[], index: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** A line that starts with a bullet marker. */
export const BULLET = /^\s*([•\-*–▪●◦‣])\s+/;
