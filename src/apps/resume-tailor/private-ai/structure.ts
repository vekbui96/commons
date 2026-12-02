/**
 * Between the `Resume` model and the contract's flat sections
 * (`{ id, heading, lines }`). Going out, the model becomes plain lines; coming
 * back, an AI version's lines are mapped onto the original resume's structure
 * (roles, dates, groups, skill labels), matched by their text. The contract
 * carries no per-role structure, so this is the best mapping available: see
 * `notes` for what couldn't be placed. Pure functions.
 */
import { isDateLine } from "../fromText";
import {
  contactLine,
  entryParts,
  sectionRole,
  type Block,
  type Resume,
  type ResumeEntry,
  type ResumeGroup,
  type ResumeSection,
} from "../model";
import { splitItems } from "../template";
import type { Role, Section } from "./types";

const MAX_LINES = 60;
const MAX_SECTIONS = 30;
const MAX_LINE = 600;
const MAX_HEADING = 120;

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max).trimEnd() : s);

function blockLine(b: Block): string {
  if (b.kind === "skills") return `${b.label}: ${b.items.join(", ")}`;
  return b.kind === "bullet" ? `- ${b.text}` : b.text;
}

function sectionId(heading: string, used: Map<string, number>): string {
  const role = sectionRole(heading);
  const base =
    role === "other"
      ? heading
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 30) || "other"
      : role;
  const n = (used.get(base) ?? 0) + 1;
  used.set(base, n);
  return n === 1 ? base : `${base}-${n}`;
}

/** The model as contract sections: a header section, then each section's lines in reading order. */
export function sectionsFromModel(resume: Resume): Section[] {
  const used = new Map<string, number>([["header", 1]]);
  const h = resume.header;
  const out: Section[] = [];
  const head = [h.name, h.headline ?? "", contactLine(h)].map((l) => l.trim()).filter(Boolean);
  if (head.length) out.push({ id: "header", heading: "", lines: head.map((l) => clip(l, MAX_LINE)) });
  for (const s of resume.sections) {
    const lines: string[] = s.blocks.map(blockLine);
    for (const e of s.entries) {
      if (e.heading) lines.push(e.heading);
      if (e.dates) lines.push(e.dates);
      lines.push(...e.blocks.map(blockLine));
      for (const g of e.groups) lines.push(g.name, ...g.blocks.map(blockLine));
    }
    const id = sectionId(s.heading, used);
    const clipped = lines.map((l) => clip(l, MAX_LINE));
    for (let i = 0; i === 0 || i < clipped.length; i += MAX_LINES)
      out.push({
        id: i === 0 ? id : `${id}-${i / MAX_LINES + 1}`,
        heading: i === 0 ? clip(s.heading, MAX_HEADING) : "",
        lines: clipped.slice(i, i + MAX_LINES),
      });
  }
  return out.slice(0, MAX_SECTIONS);
}

/** The roles (employer, title, dates) of the model's experience entries. */
export function rolesFromModel(resume: Resume, max = 30): Role[] {
  return resume.sections
    .filter((s) => sectionRole(s.heading) === "experience")
    .flatMap((s) => s.entries)
    .filter((e) => e.heading.trim())
    .slice(0, max)
    .map((e) => {
      const { primary, secondary } = entryParts(e.heading);
      return {
        employer: clip(primary, 200),
        ...(secondary ? { title: clip(secondary, 200) } : {}),
        ...(e.dates ? { dates: clip(e.dates, 200) } : {}),
      };
    });
}

/* ------------------------------------------------------------ coming back */

/** Lower case, separators and punctuation as spaces: "Acme — Engineer" ~ "Acme | Engineer". */
export function looseKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/\*\*|__/g, "")
    .replace(/\s+at\s+/g, " ")
    .replace(/[|·•,:;@()–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const BULLET = /^\s*[-•*▪●◦‣]\s+/;
const LABELLED = /^([^:,]{1,40}):\s+(.+)$/;

export interface MappedVersion {
  resume: Resume;
  /** What couldn't be placed faithfully (shown next to the downloads). */
  notes: string[];
}

function findEntry(line: string, guide: ResumeSection | undefined): ResumeEntry | undefined {
  if (!guide) return undefined;
  const key = looseKey(line);
  return guide.entries.find((e) => {
    if (!e.heading) return false;
    if (looseKey(e.heading) === key) return true;
    const { primary, secondary } = entryParts(e.heading);
    return (
      !!secondary &&
      key.includes(looseKey(primary)) &&
      key.includes(looseKey(secondary)) &&
      key.length < e.heading.length + 20
    );
  });
}

function findGroup(
  line: string,
  entry: ResumeEntry | undefined,
  guide: ResumeSection | undefined,
): string | undefined {
  const key = looseKey(line);
  const pools: ResumeGroup[][] = [entry?.groups ?? [], ...(guide?.entries ?? []).map((e) => e.groups)];
  for (const pool of pools) {
    const g = pool.find((g) => looseKey(g.name) === key);
    if (g) return g.name;
  }
  return undefined;
}

/** The kind of block a container mostly holds, for lines that arrive without a marker. */
function usualKind(blocks: Block[] | undefined, fallback: Block["kind"]): Block["kind"] {
  if (!blocks?.length) return fallback;
  const bullets = blocks.filter((b) => b.kind === "bullet").length;
  const paragraphs = blocks.filter((b) => b.kind === "paragraph").length;
  return paragraphs > bullets ? "paragraph" : "bullet";
}

function guideFor(section: Section, guide: Resume, taken: Set<ResumeSection>): ResumeSection | undefined {
  const key = looseKey(section.heading);
  const free = guide.sections.filter((s) => !taken.has(s));
  return (
    free.find((s) => looseKey(s.heading) === key) ??
    free.find(
      (s) =>
        sectionRole(s.heading) !== "other" &&
        sectionRole(s.heading) === sectionRole(section.heading || section.id),
    )
  );
}

function mapLines(lines: string[], out: ResumeSection, guide: ResumeSection | undefined, notes: string[]) {
  const skills =
    sectionRole(out.heading) === "skills" || (guide ? guide.blocks.some((b) => b.kind === "skills") : false);
  let entry: ResumeEntry | null = out.entries.at(-1) ?? null;
  let group: ResumeGroup | null = entry?.groups.at(-1) ?? null;
  let guideEntry: ResumeEntry | undefined;
  let afterHeading = false;
  let unmatched = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const marked = BULLET.test(line);
    const text = line.replace(BULLET, "").trim();

    if (!marked) {
      const e = findEntry(text, guide);
      if (e) {
        entry = { heading: e.heading, ...(e.dates ? { dates: e.dates } : {}), blocks: [], groups: [] };
        out.entries.push(entry);
        guideEntry = e;
        group = null;
        afterHeading = true;
        continue;
      }
      // The role's date line: the original dates are kept (the API flags any change).
      if (
        afterHeading &&
        entry &&
        (isDateLine(text) || (guideEntry?.dates && looseKey(text) === looseKey(guideEntry.dates)))
      ) {
        afterHeading = false;
        continue;
      }
      const g = findGroup(text, guideEntry, guide);
      if (g && entry) {
        group = { name: g, blocks: [] };
        entry.groups.push(group);
        afterHeading = false;
        continue;
      }
    }
    afterHeading = false;

    let block: Block;
    const labelled = LABELLED.exec(text);
    if (skills && labelled)
      block = { kind: "skills", label: labelled[1].trim(), items: splitItems(labelled[2]) };
    else if (marked) block = { kind: "bullet", text };
    else {
      const guideGroup = group ? guideEntry?.groups.find((x) => x.name === group?.name) : undefined;
      const container = group
        ? guideGroup?.blocks
        : entry
          ? guideEntry?.blocks.length
            ? guideEntry.blocks
            : guideEntry?.groups[0]?.blocks
          : guide?.blocks;
      const fallback = sectionRole(out.heading) === "summary" ? "paragraph" : "bullet";
      block =
        usualKind(container, fallback) === "paragraph"
          ? { kind: "paragraph", text }
          : { kind: "bullet", text };
    }
    if (group) group.blocks.push(block);
    else if (entry) entry.blocks.push(block);
    else {
      out.blocks.push(block);
      if (guide?.entries.length && block.kind === "bullet") unmatched++;
    }
  }
  if (unmatched > 0 && out.entries.length === 0)
    notes.push(`"${out.heading}": couldn't find the role headings, so its bullets sit under the section.`);
}

/**
 * An AI version's sections on top of the original resume: header details from
 * the original (a new headline is taken if the version has one), sections in
 * the version's order, roles and groups matched by their text.
 */
export function modelFromSections(sections: Section[], guide: Resume): MappedVersion {
  const notes: string[] = [];
  const header = { ...guide.header, links: [...guide.header.links], extra: [...guide.header.extra] };
  const out: ResumeSection[] = [];
  const taken = new Set<ResumeSection>();
  let current: { out: ResumeSection; guide?: ResumeSection } | null = null;

  sections.forEach((s, index) => {
    if (s.id === "header" || (index === 0 && !s.heading && !s.id.includes("-"))) {
      const known = new Set([header.name, contactLine(header), header.location ?? ""].map(looseKey));
      const headline = s.lines.find(
        (l) =>
          l.trim() &&
          !known.has(looseKey(l)) &&
          !/@|\d{3}[\s.)-]*\d{3}/.test(l) &&
          looseKey(l) !== looseKey(header.headline ?? ""),
      );
      if (headline) header.headline = headline.trim();
      return;
    }
    if (!s.heading && current) {
      mapLines(s.lines, current.out, current.guide, notes);
      return;
    }
    const g = guideFor(s, guide, taken);
    if (g) taken.add(g);
    const section: ResumeSection = { heading: s.heading || g?.heading || s.id, blocks: [], entries: [] };
    out.push(section);
    current = { out: section, guide: g };
    mapLines(s.lines, section, g, notes);
  });

  return { resume: { header, sections: out }, notes };
}
