/**
 * Reading the structure of a plain-text resume: section headings, experience
 * entries and the bullet style. Pure functions only.
 */
import { sectionRole } from "./model";
import { isTemplate } from "./template";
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
  /** True for template markdown ("## Section", "### Company | Title"). */
  markdown: boolean;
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
  // Template markdown: only "## " lines are sections ("###" entries and "####" groups are not).
  const md = /^(#{1,6})\s+(.*)$/.exec(text);
  if (md) {
    if (md[1].length !== 2) return null;
    const name = normaliseHeading(md[2]);
    for (const [kind, re] of HEADINGS) if (re.test(name)) return kind;
    const role = sectionRole(name);
    return role;
  }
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
      const heading = line
        .trim()
        .replace(/^##\s+/, "")
        .replace(/:$/, "");
      current = { kind, heading, headingLine: i, start: i + 1, end: i };
    } else if (line.trim()) {
      current.end = i;
    }
  });
  sections.push(current);
  const kept = sections.filter((s) => s.kind !== "header" || s.end >= s.start);

  const known = kept.filter((s) => s.kind !== "header" && s.kind !== "other");
  const upperHeadings = known.length > 0 && known.every((s) => s.heading === s.heading.toUpperCase());
  const marker = lines.map((line) => BULLET.exec(line)?.[1]).find(Boolean);

  const markdown = isTemplate(text);
  return {
    lines,
    sections: kept,
    entries: markdown ? markdownEntries(lines, kept) : experienceEntries(lines, kept),
    bullet: markdown ? "- " : `${marker ?? "-"} `,
    upperHeadings: markdown ? false : upperHeadings,
    markdown,
  };
}

/**
 * Template markdown: each "### Company | Title" in an Experience section is an
 * entry; an entry with "#### Group" subheads offers each group instead, so a new
 * bullet can go under the right one.
 */
function markdownEntries(lines: string[], sections: Section[]): ExperienceEntry[] {
  const entries: ExperienceEntry[] = [];
  for (const section of sections.filter((s) => s.kind === "experience")) {
    let role = "";
    let current: ExperienceEntry | null = null;
    for (let i = section.start; i <= section.end; i++) {
      const line = lines[i].trim();
      const h3 = /^###\s+(.*)$/.exec(line);
      const h4 = /^####\s+(.*)$/.exec(line);
      if (h3) {
        role = squash(h3[1]);
        current = { line: i, label: role, insertAfter: i };
        entries.push(current);
      } else if (h4 && current) {
        // A role whose bullets all sit in groups is offered only by its groups.
        const isRole = current.label === role;
        if (isRole && !lines.slice(current.line + 1, i).some((l) => BULLET.test(l)))
          entries.splice(entries.indexOf(current), 1);
        current = { line: i, label: `${role} · ${squash(h4[1])}`, insertAfter: i };
        entries.push(current);
      } else if (current && line && !line.startsWith("<!--")) {
        current.insertAfter = i;
      }
    }
  }
  return entries;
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
