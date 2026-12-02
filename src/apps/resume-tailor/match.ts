/**
 * Matching a resume against what the posting asks for: alias-aware,
 * case-insensitive, with where each match sits. The score is an honest
 * heuristic (weighted keyword overlap), not what any real ATS reports.
 */
import { DEGREES, matcherFor, type Importance, type Keyword, type PostingAnalysis } from "./extract";
import { parseResume, placeName, sectionAt, type ParsedResume } from "./resume";
import { findHits, lineOf, lineStarts, squash } from "./terms";

export interface Place {
  section: string;
  /** 1-based line number in the resume. */
  line: number;
  excerpt: string;
}

export interface CoverageItem {
  keyword: Keyword;
  covered: boolean;
  places: Place[];
}

export interface Coverage {
  /** 0–100, or null when the posting gave nothing to match. */
  score: number | null;
  covered: CoverageItem[];
  missing: CoverageItem[];
}

const WEIGHT: Record<Importance, number> = { required: 3, preferred: 1.5, mentioned: 1 };
const PHRASE_WEIGHT = 0.75;

export function weightOf(keyword: Keyword): number {
  return keyword.kind === "phrase" ? PHRASE_WEIGHT : WEIGHT[keyword.importance];
}

/** Everything the match is scored on, most important first within each kind. */
export function keywordsOf(posting: PostingAnalysis): Keyword[] {
  return [...posting.skills, ...posting.certifications, ...posting.education, ...posting.phrases];
}

function excerpt(line: string): string {
  const text = squash(line.replace(/^\s*[•\-*–▪●◦‣]\s+/, ""));
  return text.length > 110 ? `${text.slice(0, 107)}…` : text;
}

/** Where the keyword appears in the resume (up to three distinct lines). */
export function findPlaces(keyword: Keyword, resume: string, parsed: ParsedResume): Place[] {
  const starts = lineStarts(resume);
  let hits = findHits(resume, matcherFor(keyword));
  if (hits.length === 0 && keyword.kind === "education") {
    // A higher degree covers a lower one (a Master's covers "Bachelor's required").
    const asked = DEGREES.find((d) => keyword.id === `degree-${d.id}`);
    for (const degree of DEGREES.filter((d) => asked && d.rank > asked.rank)) {
      hits = findHits(
        resume,
        matcherFor({ id: `degree-${degree.id}`, terms: { loose: degree.loose, exact: degree.exact } }),
      );
      if (hits.length) break;
    }
  }
  const seen = new Set<number>();
  const places: Place[] = [];
  for (const hit of hits) {
    const line = lineOf(starts, hit.index);
    if (seen.has(line)) continue;
    seen.add(line);
    places.push({
      section: placeName(sectionAt(parsed, line)),
      line: line + 1,
      excerpt: excerpt(parsed.lines[line] ?? ""),
    });
    if (places.length === 3) break;
  }
  return places;
}

export function matchResume(
  resume: string,
  posting: PostingAnalysis,
  parsed = parseResume(resume),
): Coverage {
  const items = keywordsOf(posting).map((keyword) => {
    const places = findPlaces(keyword, resume, parsed);
    return { keyword, covered: places.length > 0, places };
  });
  const total = items.reduce((sum, item) => sum + weightOf(item.keyword), 0);
  const got = items.filter((item) => item.covered).reduce((sum, item) => sum + weightOf(item.keyword), 0);
  return {
    score: total > 0 ? Math.round((100 * got) / total) : null,
    covered: items.filter((item) => item.covered),
    missing: items.filter((item) => !item.covered),
  };
}
