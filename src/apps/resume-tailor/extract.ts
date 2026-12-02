/**
 * Reading a job posting the way a keyword-based ATS would: deterministic, no
 * network, no guessing beyond simple rules. Pure functions only.
 */
import { DICTIONARY, termsOf, type Category, type Entry } from "./dictionary";
import { compileMatcher, findHits, lineOf, lineStarts, squash, type Matcher } from "./terms";

export type Importance = "required" | "preferred" | "mentioned";
export type KeywordKind = "skill" | "certification" | "phrase" | "education";

export interface Keyword {
  id: string;
  kind: KeywordKind;
  label: string;
  category: Category | "phrase" | "education";
  importance: Importance;
  /** How many times the posting mentions it. */
  count: number;
  /** The posting's own wording at its first mention (used in questions and bullets). */
  asWritten: string;
  firstIndex: number;
  /** Search terms for the resume side: case-insensitive, and case-sensitive. */
  terms: { loose: string[]; exact: string[] };
}

export interface YearsRequirement {
  min: number;
  max?: number;
  importance: Importance;
  text: string;
}

export type Seniority =
  "Intern" | "Junior" | "Mid-level" | "Senior" | "Staff" | "Principal" | "Lead" | "Manager" | "Director";

export interface PostingAnalysis {
  title: string | null;
  seniority: { level: Seniority; from: "title" | "posting" | "years" } | null;
  years: YearsRequirement[];
  education: Keyword[];
  skills: Keyword[];
  certifications: Keyword[];
  phrases: Keyword[];
}

const RANK: Record<Importance, number> = { required: 2, preferred: 1, mentioned: 0 };

export function stronger(a: Importance, b: Importance): Importance {
  return RANK[a] >= RANK[b] ? a : b;
}

/* ---------------------------------------------------------------- importance */

const PREFERRED_CUE =
  /\b(preferred|nice[\s-]to[\s-]haves?|a plus|bonus|ideally|desired|desirable|good to have|pluses)\b/i;
const REQUIRED_CUE = /\b(required|requirements?|must|mandatory|need to have|minimum|basic qualifications)\b/i;
const REQUIRED_HEADING =
  /\b(requirements?|required|qualifications|must[\s-]haves?|what you('ll)? need|what (we're|we are) looking for|you have|who you are|what you bring|skills|minimum)\b/i;
const NEUTRAL_HEADING =
  /\b(responsibilities|what you('ll)? do|about|the role|benefits|perks|compensation|salary|why join|our team|day to day|location)\b/i;

/** A short line that names a part of the posting ("Requirements", "Nice to have:"). */
function isHeading(line: string): boolean {
  const text = line.trim();
  if (!text || /^[•\-*–▪●]/.test(text) || text.length > 50) return false;
  const words = text.replace(/:$/, "").split(/\s+/).length;
  return words <= 6 && (text.endsWith(":") || !/[.!?,;]$/.test(text));
}

/** Importance of every line: from its own wording first, then from the heading it sits under. */
export function lineImportance(text: string): Importance[] {
  let section: Importance = "mentioned";
  return text.split("\n").map((line) => {
    if (isHeading(line)) {
      if (PREFERRED_CUE.test(line)) section = "preferred";
      else if (REQUIRED_HEADING.test(line)) section = "required";
      else if (NEUTRAL_HEADING.test(line) || line.trim().endsWith(":")) section = "mentioned";
      return section;
    }
    if (PREFERRED_CUE.test(line)) return "preferred";
    if (REQUIRED_CUE.test(line)) return "required";
    return section;
  });
}

/* ------------------------------------------------------------- keyword search */

const MATCHERS = new Map<string, Matcher>();

export function matcherFor(keyword: Pick<Keyword, "id" | "terms">): Matcher {
  const key = `${keyword.id}|${keyword.terms.loose.join("|")}|${keyword.terms.exact.join("|")}`;
  let matcher = MATCHERS.get(key);
  if (!matcher) {
    matcher = compileMatcher(keyword.terms.loose, keyword.terms.exact);
    MATCHERS.set(key, matcher);
  }
  return matcher;
}

function fromHits(
  base: Omit<Keyword, "importance" | "count" | "asWritten" | "firstIndex">,
  text: string,
  importance: Importance[],
  starts: number[],
): Keyword | null {
  const hits = findHits(text, matcherFor(base));
  if (hits.length === 0) return null;
  const level = hits.reduce<Importance>(
    (acc, hit) => stronger(acc, importance[lineOf(starts, hit.index)] ?? "mentioned"),
    "mentioned",
  );
  return {
    ...base,
    importance: level,
    count: hits.length,
    asWritten: hits[0].surface,
    firstIndex: hits[0].index,
  };
}

function entryKeyword(entry: Entry): Omit<Keyword, "importance" | "count" | "asWritten" | "firstIndex"> {
  return {
    id: entry.id,
    kind: entry.category === "certification" ? "certification" : "skill",
    label: entry.label,
    category: entry.category,
    terms: termsOf(entry),
  };
}

/** Most important first, then most mentioned, then in posting order. */
export function byPriority(a: Keyword, b: Keyword): number {
  return RANK[b.importance] - RANK[a.importance] || b.count - a.count || a.firstIndex - b.firstIndex;
}

/* ---------------------------------------------------------------- job title */

const ROLE =
  "engineer|developer|manager|analyst|designer|scientist|specialist|consultant|architect|lead|director|coordinator|administrator|associate|intern|officer|strategist|writer|researcher|technician|accountant|recruiter|marketer|representative|owner|programmer|tester|head";
const CAPITAL_ROLE = ROLE.split("|")
  .map((role) => role.charAt(0).toUpperCase() + role.slice(1))
  .join("|");
const ROLE_NOUN = new RegExp(`\\b(${ROLE})s?\\b`, "i");
const LABELLED_TITLE = /^\s*(?:job title|title|position|role)\s*[:\-–]\s*(.+)$/im;

function cleanTitle(raw: string): string {
  return squash(
    raw
      .replace(/\(.*?\)/g, " ")
      .split(/\s+(?:at|@|\||—|–|-)\s+/i)[0]
      .replace(/[:.,;]+$/, ""),
  );
}

export function extractTitle(text: string): string | null {
  const labelled = LABELLED_TITLE.exec(text);
  if (labelled && ROLE_NOUN.test(labelled[1])) return cleanTitle(labelled[1]);
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3);
  for (const line of lines) {
    const title = cleanTitle(line);
    if (title.length <= 80 && title.split(/\s+/).length <= 8 && ROLE_NOUN.test(title)) return title;
  }
  const inProse = new RegExp(
    `\\b((?:(?:senior|sr\\.?|junior|jr\\.?|lead|staff|principal)\\s+)?(?:[A-Z][\\w/+-]*\\s+){1,3}(?:${CAPITAL_ROLE}))\\b`,
  ).exec(text);
  return inProse ? cleanTitle(inProse[1]) : null;
}

/* ---------------------------------------------------------------- seniority */

const SENIORITY: [Seniority, RegExp][] = [
  ["Director", /\b(director|vp|vice president|head of)\b/i],
  ["Principal", /\bprincipal\b/i],
  ["Staff", /\bstaff\b/i],
  ["Lead", /\b(lead|tech lead|team lead)\b/i],
  ["Senior", /\b(senior|sr\.?)(?![A-Za-z])/i],
  ["Manager", /\bmanager\b/i],
  ["Junior", /\b(junior|jr\.?|entry[\s-]level|graduate|new grad)(?![A-Za-z])/i],
  ["Intern", /\b(intern|internship)\b/i],
];

export function extractSeniority(
  title: string | null,
  text: string,
  years: YearsRequirement[],
): PostingAnalysis["seniority"] {
  if (title) for (const [level, re] of SENIORITY) if (re.test(title)) return { level, from: "title" };
  const head = text.slice(0, 400);
  for (const [level, re] of SENIORITY)
    if (level !== "Lead" && level !== "Manager" && re.test(head)) return { level, from: "posting" };
  const most = Math.max(-1, ...years.map((y) => y.min));
  if (most < 0) return null;
  return { level: most >= 7 ? "Senior" : most >= 3 ? "Mid-level" : "Junior", from: "years" };
}

/* -------------------------------------------------------------------- years */

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
};
const NUM = `(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")})`;
const YEARS = new RegExp(
  `${NUM}\\s*(?:\\+|plus)?\\s*(?:(?:-|–|to)\\s*${NUM}\\s*)?\\+?\\s*(?:years?|yrs?)\\b`,
  "gi",
);

function toNumber(value: string): number {
  return NUMBER_WORDS[value.toLowerCase()] ?? Number(value);
}

export function extractYears(text: string, importance: Importance[]): YearsRequirement[] {
  const starts = lineStarts(text);
  const lines = text.split("\n");
  const found: YearsRequirement[] = [];
  for (const m of text.matchAll(YEARS)) {
    const index = m.index ?? 0;
    const line = lineOf(starts, index);
    if (!/experien|working|professional|industry|hands[\s-]on/i.test(lines[line])) continue;
    const min = toNumber(m[1]);
    const max = m[2] ? toNumber(m[2]) : undefined;
    if (min > 40 || (max !== undefined && max < min)) continue;
    found.push({
      min,
      max,
      importance: importance[line] ?? "mentioned",
      text: squash(lines[line].replace(/^[•\-*–▪●]\s*/, "")),
    });
  }
  return found;
}

/* ---------------------------------------------------------------- education */

interface DegreeRule {
  id: string;
  label: string;
  rank: number;
  loose: string[];
  exact: string[];
}

/** Degree levels, lowest first. `rank` lets a higher degree cover a lower one. */
export const DEGREES: DegreeRule[] = [
  {
    id: "associate",
    label: "Associate degree",
    rank: 1,
    loose: ["associate degree", "associate's degree", "associates degree"],
    exact: [],
  },
  {
    id: "bachelor",
    label: "Bachelor's degree",
    rank: 2,
    loose: [
      "bachelor",
      "bachelor's",
      "bachelors",
      "undergraduate degree",
      "B.S.",
      "B.A.",
      "B.Sc.",
      "BSc",
      "B.Eng.",
    ],
    exact: ["BS", "BA", "BEng"],
  },
  {
    id: "master",
    label: "Master's degree",
    rank: 3,
    loose: ["master's", "masters", "master of", "M.S.", "M.Sc.", "MSc", "MBA", "M.Eng."],
    exact: ["MS"],
  },
  { id: "phd", label: "PhD", rank: 4, loose: ["PhD", "Ph.D.", "doctorate", "doctoral degree"], exact: [] },
];

const FIELD = /degree\s+in\s+([A-Za-z][A-Za-z ,/&]*?)(?=\s+or\s|\s*[.;\n(]|,\s*(?:or|and)\s|$)/i;

export function extractEducation(text: string, importance: Importance[]): Keyword[] {
  const starts = lineStarts(text);
  const lines = text.split("\n");
  const found: Keyword[] = [];
  for (const degree of DEGREES) {
    const keyword = fromHits(
      {
        id: `degree-${degree.id}`,
        kind: "education",
        label: degree.label,
        category: "education",
        terms: { loose: degree.loose, exact: degree.exact },
      },
      text,
      importance,
      starts,
    );
    if (!keyword) continue;
    const line = lines[lineOf(starts, keyword.firstIndex)];
    const field = FIELD.exec(line)?.[1]?.trim();
    const label = field ? `${degree.label} in ${field}` : degree.label;
    found.push({ ...keyword, label, asWritten: label });
  }
  return found;
}

/* ------------------------------------------------------------------ phrases */

/** A title without seniority words ("Senior Platform Engineer" -> "Platform Engineer"). */
export function coreTitleWords(title: string): string {
  return squash(
    title.replace(/\b(senior|sr\.?|junior|jr\.?|lead|staff|principal|i{1,3}|iv)(?![A-Za-z])/gi, " "),
  );
}

export const STOP_WORDS = new Set(
  (
    "a about above across after again all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers how i if in into is it its itself just let me more most my no nor not of off on once only or other our ours out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours " +
    // Posting boilerplate: words every posting repeats that say nothing about the job.
    "able ability abilities apply applicants based benefits best candidate candidates company day days degree e.g eg employer equal equivalent etc excellent experience experienced familiar familiarity field good great help highly ideal ideally include includes including join job knowledge least looking minimum must need needs new nice opportunity per plus position preferred proficiency proficient proven related required requirement requirements responsibilities role skill skills solid strong team teams understanding using use well within work working year years like make makes making get every one two three four five ensure etc us want wants ll re ve s t"
  ).split(/\s+/),
);

const TOKEN = /[a-z0-9][a-z0-9+#'-]*[a-z0-9+#]|[a-z0-9]/g;

interface Candidate {
  words: string[];
  count: number;
}

/** The posting with every dictionary hit blanked out, so phrases never repeat a known skill. */
export function maskKnown(text: string, known: Keyword[]): string {
  const chars = [...text];
  for (const keyword of known)
    for (const hit of findHits(text, matcherFor(keyword)))
      for (let i = hit.index; i < hit.index + hit.surface.length; i++) chars[i] = "|";
  return chars.join("");
}

/**
 * Repeated 1–3 word phrases after stop words are removed, leaving out known
 * skills (already listed) and the job title itself (checked separately).
 */
export function extractPhrases(
  text: string,
  importance: Importance[],
  known: Keyword[],
  title: string | null = null,
): Keyword[] {
  const counts = new Map<string, Candidate>();
  for (const segment of maskKnown(text, known)
    .toLowerCase()
    .split(/[\n.,;:!?()•|/"“”]+|\s[-–—]\s/)) {
    const tokens = segment.match(TOKEN) ?? [];
    let run: string[] = [];
    const flush = () => {
      for (let n = 1; n <= 3; n++)
        for (let i = 0; i + n <= run.length; i++) {
          const words = run.slice(i, i + n);
          const key = words.join(" ");
          const entry = counts.get(key) ?? { words, count: 0 };
          entry.count++;
          counts.set(key, entry);
        }
      run = [];
    };
    for (const token of tokens) {
      const word = token.replace(/'s$/, "");
      if (STOP_WORDS.has(word) || /^\d+$/.test(word) || word.length < 2) flush();
      else run.push(word);
    }
    flush();
  }

  // The title's own words in sequence ("platform engineer") are the title, not a phrase.
  const inTitle = (words: string[]) =>
    !!title && words.length > 1 && ` ${title.toLowerCase()} `.includes(` ${words.join(" ")} `);
  const candidates = [...counts.values()].filter(
    ({ words, count }) =>
      (words.length === 1 ? count >= 3 && words[0].length >= 4 : count >= 2) && !inTitle(words),
  );
  // Drop a phrase when a longer one that contains it is just as frequent.
  const kept = candidates.filter(
    (c) =>
      !candidates.some(
        (other) =>
          other.words.length > c.words.length &&
          other.count >= c.count &&
          ` ${other.words.join(" ")} `.includes(` ${c.words.join(" ")} `),
      ),
  );
  const weight = (c: Candidate) => c.count * (1 + 0.5 * (c.words.length - 1));
  kept.sort((a, b) => weight(b) - weight(a) || b.words.length - a.words.length);

  const starts = lineStarts(text);
  const phrases: Keyword[] = [];
  for (const c of kept.slice(0, 10)) {
    const label = c.words.join(" ");
    const keyword = fromHits(
      {
        id: `phrase-${label.replace(/[^a-z0-9]+/g, "-")}`,
        kind: "phrase",
        label,
        category: "phrase",
        terms: { loose: [label], exact: [] },
      },
      text,
      importance,
      starts,
    );
    // Drop a capital that only comes from a title or sentence start ("Platform" -> "platform"); keep acronyms.
    if (keyword) {
      const asWritten = keyword.asWritten.slice(1) === label.slice(1) ? label : keyword.asWritten;
      phrases.push({ ...keyword, count: c.count, asWritten });
    }
  }
  return phrases;
}

/* -------------------------------------------------------------------- whole */

const ENTRY_BASES = DICTIONARY.map(entryKeyword);

export function analysePosting(text: string): PostingAnalysis {
  const importance = lineImportance(text);
  const starts = lineStarts(text);
  const found = ENTRY_BASES.map((base) => fromHits(base, text, importance, starts)).filter(
    (keyword): keyword is Keyword => keyword !== null,
  );
  const skills = found.filter((k) => k.kind === "skill").sort(byPriority);
  const certifications = found.filter((k) => k.kind === "certification").sort(byPriority);
  const years = extractYears(text, importance);
  const title = extractTitle(text);
  return {
    title,
    seniority: extractSeniority(title, text, years),
    years,
    education: extractEducation(text, importance),
    skills,
    certifications,
    phrases: extractPhrases(text, importance, found, title),
  };
}
