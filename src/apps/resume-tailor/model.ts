/**
 * The structured resume behind the template format (`template.ts`), the PDF
 * layout (`layout.ts`) and the tailored output. Pure types and helpers.
 */

export type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "bullet"; text: string }
  /** A labelled list line: "- **Languages:** Go, Python". */
  | { kind: "skills"; label: string; items: string[] };

/** An optional bullet group inside an entry ("#### Group"). */
export interface ResumeGroup {
  name: string;
  blocks: Block[];
  /** Source line (0-based) of the "####" line, when parsed. */
  line?: number;
}

/** "### Company | Title" (or a project name), its date line, its bullets and groups. */
export interface ResumeEntry {
  heading: string;
  dates?: string;
  /** Blocks before the first group. */
  blocks: Block[];
  groups: ResumeGroup[];
  /** Source line (0-based) of the "###" line, when parsed. */
  line?: number;
}

export interface ResumeSection {
  heading: string;
  /** Blocks before the first entry. */
  blocks: Block[];
  entries: ResumeEntry[];
  line?: number;
}

export interface ResumeHeader {
  name: string;
  headline?: string;
  location?: string;
  email?: string;
  phone?: string;
  links: string[];
  /** Front-matter fields the template doesn't know; kept so nothing is lost. */
  extra: { key: string; value: string }[];
}

export interface Resume {
  header: ResumeHeader;
  sections: ResumeSection[];
}

export type SectionRole =
  "summary" | "skills" | "experience" | "projects" | "education" | "certifications" | "other";

/** What a section heading is for, from its words ("AI Engineering Projects" -> projects). */
export function sectionRole(heading: string): SectionRole {
  const h = heading.toLowerCase();
  if (/certif|licen[cs]e/.test(h)) return "certifications";
  if (/experience|employment|work history|career history/.test(h)) return "experience";
  if (/skill|competenc|technolog|tech stack|tools/.test(h)) return "skills";
  if (/project/.test(h)) return "projects";
  if (/education|academic/.test(h)) return "education";
  if (/summary|profile|about|objective|overview/.test(h)) return "summary";
  return "other";
}

/** "Company | Title" -> { primary: "Company", secondary: "Title" }. */
export function entryParts(heading: string): { primary: string; secondary: string } {
  const i = heading.indexOf(" | ");
  if (i < 0) return { primary: heading.trim(), secondary: "" };
  return { primary: heading.slice(0, i).trim(), secondary: heading.slice(i + 3).trim() };
}

export function emptyHeader(name = ""): ResumeHeader {
  return { name, links: [], extra: [] };
}

/** "City | email | phone | link" */
export function contactLine(header: ResumeHeader): string {
  return [header.location, header.email, header.phone, ...header.links]
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .join(" | ");
}

/** Every block in a section, in reading order (sections, entries, groups). */
export function allBlocks(section: ResumeSection): Block[] {
  return [
    ...section.blocks,
    ...section.entries.flatMap((e) => [...e.blocks, ...e.groups.flatMap((g) => g.blocks)]),
  ];
}

function blockText(block: Block): string {
  return block.kind === "skills" ? `${block.label}: ${block.items.join(", ")}` : block.text;
}

/** Plain text, for the .txt download: capital headings, "-" bullets, "Label: a, b" skills. */
export function modelToText(resume: Resume): string {
  const out: string[] = [];
  const h = resume.header;
  for (const line of [h.name, h.headline ?? "", contactLine(h)]) if (line.trim()) out.push(line.trim());
  const blocks = (list: Block[]) => list.map((b) => (b.kind === "bullet" ? `- ${b.text}` : blockText(b)));
  for (const s of resume.sections) {
    out.push("");
    if (s.heading) out.push(s.heading.toUpperCase());
    out.push(...blocks(s.blocks));
    for (const e of s.entries) {
      if (e.heading) out.push(e.heading);
      if (e.dates) out.push(e.dates);
      out.push(...blocks(e.blocks));
      for (const g of e.groups) out.push(g.name, ...blocks(g.blocks));
    }
  }
  return out.join("\n").trim();
}

/** `<Name>_Resume_<Company-or-Role>.pdf`, words joined by underscores. */
export function pdfFileName(name: string, target?: string | null): string {
  const words = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .join("_");
  const parts = [words(name), "Resume", words(target ?? "")].filter(Boolean);
  return `${parts.join("_").slice(0, 120)}.pdf`;
}
