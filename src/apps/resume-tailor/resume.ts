/**
 * Reading the structure of a plain-text resume: section headings, experience
 * entries and the bullet style. Pure functions only.
 */
import { BULLET, squash } from "./terms";

export type SectionKind =
  "summary" | "experience" | "education" | "skills" | "projects" | "certifications" | "other" | "header";

const HEADINGS: [Exclude<SectionKind, "other" | "header">, RegExp][] = [
  ["summary", /^(professional |career )?(summary|profile|about( me)?|objective|overview)$/],
  [
    "experience",
    /^((work|professional|relevant|employment) )?(experience|history)$|^employment( history)?$|^work history$|^career history$/,
  ],
  ["education", /^education( and training)?$|^academic background$/],
  [
    "skills",
    /^((technical|core|key|relevant) )?(skills|competencies|technologies)( and tools)?$|^tools( and technologies)?$|^tech stack$/,
  ],
  ["projects", /^((personal|selected|side|key) )?projects$/],
  ["certifications", /^(licenses (and|&) )?certifications?( (and|&) licenses)?$|^certificates$/],
];

export interface Section {
  kind: SectionKind;
  /** The heading as written ("" for the lines above the first heading). */
  heading: string;
  /** Index of the heading line (-1 for the header block). */
  headingLine: number;
  /** First and last line index of the section body (inclusive; end < start if empty). */
  start: number;
  end: number;
}

export interface ExperienceEntry {
  /** Line index of the entry's first header line. */
  line: number;
  label: string;
  /** Line index after which a new bullet goes. */
  insertAfter: number;
}

export interface ParsedResume {
  lines: string[];
  sections: Section[];
  entries: ExperienceEntry[];
  /** The resume's own bullet marker, e.g. "- " or "• ". */
  bullet: string;
  /** True when the headings are written in capitals. */
  upperHeadings: boolean;
}

function normaliseHeading(line: string): string {
  return line
    .trim()
    .replace(/[:\s]+$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/** The standard section a heading line names, or null. */
export function headingKind(line: string): Exclude<SectionKind, "header"> | null {
  const text = line.trim();
  if (!text || BULLET.test(text) || text.length > 40 || text.split(/\s+/).length > 5) return null;
  const name = normaliseHeading(text);
  for (const [kind, re] of HEADINGS) if (re.test(name)) return kind;
  // An unknown heading: a short line in capitals ("VOLUNTEERING").
  if (/^[A-Z][A-Z &/-]{2,}:?$/.test(text)) return "other";
  return null;
}

export function parseResume(text: string): ParsedResume {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const sections: Section[] = [];
  let current: Section = { kind: "header", heading: "", headingLine: -1, start: 0, end: -1 };
  lines.forEach((line, i) => {
    const kind = headingKind(line);
    if (kind) {
      sections.push(current);
      current = { kind, heading: line.trim().replace(/:$/, ""), headingLine: i, start: i + 1, end: i };
    } else if (line.trim()) {
      current.end = i;
    }
  });
  sections.push(current);
  const kept = sections.filter((s) => s.kind !== "header" || s.end >= s.start);

  const known = kept.filter((s) => s.kind !== "header" && s.kind !== "other");
  const upperHeadings = known.length > 0 && known.every((s) => s.heading === s.heading.toUpperCase());
  const marker = lines.map((line) => BULLET.exec(line)?.[1]).find(Boolean);

  return {
    lines,
    sections: kept,
    entries: experienceEntries(lines, kept),
    bullet: `${marker ?? "-"} `,
    upperHeadings,
  };
}

/**
 * Entries in the Experience sections: a run of plain lines (title, company,
 * dates) followed by its bullets.
 */
function experienceEntries(lines: string[], sections: Section[]): ExperienceEntry[] {
  const entries: ExperienceEntry[] = [];
  for (const section of sections.filter((s) => s.kind === "experience")) {
    let entry: ExperienceEntry | null = null;
    let headerLines: string[] = [];
    let previousWasBullet = true;
    for (let i = section.start; i <= section.end; i++) {
      const line = lines[i];
      if (!line.trim()) continue;
      const bullet = BULLET.test(line);
      if (!bullet && (previousWasBullet || !entry)) {
        entry = { line: i, label: "", insertAfter: i };
        headerLines = [];
        entries.push(entry);
      }
      if (entry) {
        if (!bullet && headerLines.length < 2) {
          headerLines.push(squash(line));
          entry.label = headerLines.join(" · ");
        }
        entry.insertAfter = i;
      }
      previousWasBullet = bullet;
    }
  }
  return entries;
}

/** The section that holds line `index`. */
export function sectionAt(parsed: ParsedResume, index: number): Section | undefined {
  return parsed.sections.find(
    (s) => index === s.headingLine || (index >= s.start && index <= Math.max(s.end, s.start)),
  );
}

/** A friendly name for where a line sits ("Experience", "Top of resume"). */
export function placeName(section: Section | undefined): string {
  if (!section || section.kind === "header") return "Top of resume";
  const heading = section.heading;
  return heading === heading.toUpperCase() ? heading.charAt(0) + heading.slice(1).toLowerCase() : heading;
}
