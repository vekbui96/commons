/**
 * Turning confirmed answers into a tailored draft: suggested bullets in the
 * posting's own wording, Skills additions, and suggestions. Pure functions.
 * Nothing is ever added unless the user answered Yes for it.
 */
import { matcherFor, type Keyword, type PostingAnalysis } from "./extract";
import { coreTitle, headlineText } from "./checks";
import type { CoverageItem } from "./match";
import { questionFor } from "./parts";
import { parseResume, type ParsedResume, type SectionKind } from "./resume";
import { BULLET, findHits, squash } from "./terms";

export type Choice = "yes" | "no" | "skip";

/** Where a confirmed item goes: an experience entry (by its line) or a section. */
export type Target = `entry:${number}` | "skills" | "projects" | "certifications" | "education";

export interface Answer {
  choice: Choice;
  detail: string;
  target: Target;
}

export type Answers = Record<string, Answer>;

export interface GapQuestion {
  id: string;
  keyword: Keyword;
  prompt: string;
  detailLabel: string;
  defaultTarget: Target;
}

export interface Insertion {
  keywordId: string;
  target: Target;
  /** The line as it appears in the draft. */
  text: string;
}

export interface Suggestion {
  id: "reorder-skills" | "mirror-title";
  text: string;
  /** Text the user can paste (the reordered skills line, the title). */
  value?: string;
}

export interface Draft {
  text: string;
  insertions: Insertion[];
  skillsAdded: string[];
  suggestions: Suggestion[];
}

/* ---------------------------------------------------------------- questions */

export function defaultTarget(keyword: Keyword, parsed: ParsedResume): Target {
  if (keyword.kind === "certification") return "certifications";
  if (keyword.kind === "education") return "education";
  const entry = parsed.entries[0];
  return entry ? `entry:${entry.line}` : keyword.kind === "skill" ? "skills" : "projects";
}

export function questionsFor(missing: CoverageItem[], parsed: ParsedResume): GapQuestion[] {
  return missing.map(({ keyword }) => ({
    id: keyword.id,
    keyword,
    ...questionFor(keyword),
    defaultTarget: defaultTarget(keyword, parsed),
  }));
}

/* ------------------------------------------------------------------ bullets */

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The user's own words, tidied: no bullet, no "Yes,", no leading "I", no final full stop. */
export function tidyDetail(detail: string): string {
  return squash(detail)
    .replace(BULLET, "")
    .replace(/^(yes|yeah|yep)\b[\s,.:;!-]*/i, "")
    .replace(/^i\s+(?=[a-z])/i, "")
    .replace(/[\s.;,]+$/, "");
}

/**
 * The suggested line for a confirmed item, in the posting's exact wording.
 * If the user's answer names the item another way ("k8s"), the posting's
 * wording replaces it; otherwise it is added.
 */
export function buildBullet(keyword: Keyword, detail: string): string {
  const term = keyword.asWritten;
  const said = tidyDetail(detail);
  if (keyword.kind === "certification" || keyword.kind === "education")
    return said ? `${term}: ${said}` : term;
  if (!said) return `Used ${term} to [what you did, and the result].`;
  const hits = findHits(said, matcherFor(keyword));
  if (hits.length) {
    let out = said;
    for (const hit of [...hits].reverse())
      out = out.slice(0, hit.index) + term + out.slice(hit.index + hit.surface.length);
    return `${capitalise(out)}.`;
  }
  return keyword.kind === "phrase"
    ? `${capitalise(said)}, working on ${term}.`
    : `${capitalise(said)} using ${term}.`;
}

/* -------------------------------------------------------------------- draft */

const SECTION_NAMES: Record<Exclude<Target, `entry:${number}`>, string> = {
  skills: "Skills",
  projects: "Projects",
  certifications: "Certifications",
  education: "Education",
};

interface Plan {
  /** Insert after this line index (lines.length - 1 for the end). */
  after: number;
  lines: string[];
  order: number;
}

/** The skills listed in a Skills line: "Languages: Go, Python" -> ["Go", "Python"]. */
export function skillsInLine(line: string): string[] {
  const list = line
    .replace(BULLET, "")
    .replace(/\*\*/g, "")
    .replace(/^[^:,]{1,30}:\s*/, "");
  return list
    .split(/\s*[,;|·•]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function buildDraft(
  resume: string,
  posting: PostingAnalysis,
  questions: GapQuestion[],
  answers: Answers,
  parsed: ParsedResume = parseResume(resume),
): Draft {
  const lines = parsed.lines;
  const plans: Plan[] = [];
  const insertions: Insertion[] = [];
  const newSections = new Map<string, string[]>();
  const sectionOf = (kind: SectionKind) => parsed.sections.filter((s) => s.kind === kind).at(-1);
  const heading = (name: string) => (parsed.upperHeadings ? name.toUpperCase() : name);

  const confirmed = questions.filter((q) => answers[q.id]?.choice === "yes");

  // Confirmed hard skills always join the Skills list, wherever their bullet goes.
  const skillsSection = sectionOf("skills");
  const listed = new Set(
    skillsSection
      ? lines
          .slice(skillsSection.start, skillsSection.end + 1)
          .flatMap(skillsInLine)
          .map((s) => s.toLowerCase())
      : [],
  );
  const skillsAdded = confirmed
    .filter((q) => q.keyword.kind === "skill" && !listed.has(q.keyword.asWritten.toLowerCase()))
    .map((q) => q.keyword.asWritten);

  confirmed.forEach((q, order) => {
    const answer = answers[q.id];
    const target = answer.target;
    if (target === "skills") {
      if (q.keyword.kind !== "skill" && !listed.has(q.keyword.asWritten.toLowerCase()))
        skillsAdded.push(q.keyword.asWritten);
      insertions.push({ keywordId: q.id, target, text: q.keyword.asWritten });
      return;
    }
    const text = `${parsed.bullet}${buildBullet(q.keyword, answer.detail)}`;
    insertions.push({ keywordId: q.id, target, text });
    if (target.startsWith("entry:")) {
      const entry = parsed.entries.find((e) => `entry:${e.line}` === target);
      if (entry) {
        plans.push({ after: entry.insertAfter, lines: [text], order });
        return;
      }
    }
    const kind = (target.startsWith("entry:") ? "experience" : target) as SectionKind;
    const section = sectionOf(kind);
    if (section) plans.push({ after: Math.max(section.end, section.headingLine), lines: [text], order });
    else {
      const name = kind === "experience" ? "Experience" : SECTION_NAMES[kind as keyof typeof SECTION_NAMES];
      newSections.set(name, [...(newSections.get(name) ?? []), text]);
    }
  });

  // Skills additions join the last Skills line when it is a list, else get a line of their own.
  const out = [...lines];
  if (skillsAdded.length) {
    if (skillsSection && skillsSection.end >= skillsSection.start) {
      const last = lines[skillsSection.end];
      if (/[,;]/.test(last)) {
        const sep = last.includes(";") && !last.includes(",") ? "; " : ", ";
        out[skillsSection.end] = `${last.replace(/[\s,;]+$/, "")}${sep}${skillsAdded.join(sep)}`;
      } else plans.push({ after: skillsSection.end, lines: [skillsAdded.join(", ")], order: -1 });
    } else newSections.set("Skills", [skillsAdded.join(", ")]);
  }

  // Apply from the bottom up so earlier line numbers stay valid.
  const grouped = new Map<number, string[]>();
  for (const plan of [...plans].sort((a, b) => a.order - b.order))
    grouped.set(plan.after, [...(grouped.get(plan.after) ?? []), ...plan.lines]);
  for (const after of [...grouped.keys()].sort((a, b) => b - a))
    out.splice(after + 1, 0, ...(grouped.get(after) ?? []));

  while (out.length && !out[out.length - 1].trim()) out.pop();
  for (const [name, body] of newSections) out.push("", heading(name), ...body);

  return { text: out.join("\n"), insertions, skillsAdded, suggestions: suggestionsFor(posting, parsed) };
}

/* -------------------------------------------------------------- suggestions */

export function suggestionsFor(posting: PostingAnalysis, parsed: ParsedResume): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const skillsSection = parsed.sections.find((s) => s.kind === "skills");
  if (skillsSection) {
    const current = parsed.lines.slice(skillsSection.start, skillsSection.end + 1).flatMap(skillsInLine);
    const rank = (skill: string) => {
      const i = posting.skills.findIndex((k) => findHits(skill, matcherFor(k)).length > 0);
      return i < 0 ? Number.POSITIVE_INFINITY : i;
    };
    const reordered = current
      .map((skill, i) => ({ skill, i, rank: rank(skill) }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((s) => s.skill);
    if (reordered.some((s, i) => s !== current[i]))
      suggestions.push({
        id: "reorder-skills",
        text: "Lead your Skills with what the posting asks for most:",
        value: reordered.join(", "),
      });
  }
  if (posting.title) {
    const head = headlineText(parsed).toLowerCase();
    if (!head.includes(posting.title.toLowerCase()) && !head.includes(coreTitle(posting.title).toLowerCase()))
      suggestions.push({
        id: "mirror-title",
        text: "Mirror the posting's job title in your headline, if it is accurate for you:",
        value: posting.title,
      });
  }
  return suggestions;
}

/* ----------------------------------------------------------------- markdown */

/** The draft as Markdown: the first line as the title, headings as "##", bullets as "-". */
export function toMarkdown(text: string): string {
  const parsed = parseResume(text);
  const headings = new Set(parsed.sections.map((s) => s.headingLine));
  let titled = false;
  return parsed.lines
    .map((line, i) => {
      if (!line.trim()) return "";
      if (headings.has(i)) return `## ${line.trim().replace(/:$/, "")}`;
      if (!titled) {
        titled = true;
        return `# ${line.trim()}`;
      }
      if (BULLET.test(line)) return line.replace(BULLET, "- ");
      return `${line.trim()}  `;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}
