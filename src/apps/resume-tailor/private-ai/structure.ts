/**
 * Between the `Resume` model and the contract's sections. Going out, the
 * model becomes structured sections (`intro`, `skills`, `entries` with a `ref`
 * to the resume's roles, projects and education) plus derived `lines`, so an
 * API from before structured sections still reads them. Coming back, a
 * structured version maps straight onto the original resume by `ref`; a plain
 * (or old) version's lines are matched by their text. See `notes` for what
 * couldn't be placed. Pure functions.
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
import type { Education, Entry, Project, ResumeHeaderInput, Role, Section, SkillLine } from "./types";

/** Contract limits (docs/api-contract.md, newJob and "Structured sections"). */
export const STRUCT = {
  sections: 30,
  sectionLines: 200,
  line: 600,
  heading: 120,
  intro: 60,
  skills: 40,
  skillLabel: 80,
  skillItems: 60,
  skillItem: 120,
  entries: 30,
  entryHeading: 300,
  dates: 200,
  bullets: 40,
  groups: 12,
  groupName: 120,
  roles: 30,
  projects: 30,
  education: 20,
  field: 200,
  links: 10,
  link: 300,
} as const;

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

/* ------------------------------------------------------- resume entries */

/** Which resume list an entry belongs to, from its section: roles, education, or (anything else) projects. */
type EntryKind = "role" | "project" | "education";

function entryKind(sectionHeading: string): EntryKind {
  const role = sectionRole(sectionHeading);
  return role === "experience" ? "role" : role === "education" ? "education" : "project";
}

export interface ResumeEntries {
  roles: Role[];
  projects: Project[];
  education: Education[];
  /** Each resume entry's id (the `ref` a draft or version entry carries). */
  ids: Map<ResumeEntry, string>;
  /** The other way round, for mapping a version back. */
  byId: Map<string, ResumeEntry>;
}

/**
 * The resume's entries as contract roles, projects and education, each with a
 * stable id (a slug of the employer, project or school, unique across all
 * three). The same resume always gives the same ids.
 */
export function resumeEntries(resume: Resume): ResumeEntries {
  const out: ResumeEntries = { roles: [], projects: [], education: [], ids: new Map(), byId: new Map() };
  const used = new Map<string, number>();
  const idFor = (text: string) => {
    const base =
      text
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 36)
        .replace(/-$/, "") || "entry";
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
  for (const s of resume.sections) {
    const kind = entryKind(s.heading);
    for (const e of s.entries) {
      if (!e.heading.trim()) continue;
      const { primary, secondary } = entryParts(e.heading);
      const groups = e.groups.slice(0, 30).map((g) => clip(g.name, STRUCT.groupName));
      const dates = e.dates ? { dates: clip(e.dates, STRUCT.field) } : {};
      if (kind === "role" && out.roles.length < STRUCT.roles) {
        const id = idFor(primary);
        out.roles.push({
          id,
          employer: clip(primary, STRUCT.field),
          ...(secondary ? { title: clip(secondary, STRUCT.field) } : {}),
          ...dates,
          groups,
        });
        out.ids.set(e, id);
      } else if (kind === "education" && out.education.length < STRUCT.education) {
        const id = idFor(primary);
        out.education.push({
          id,
          school: clip(primary, STRUCT.field),
          ...(secondary ? { degree: clip(secondary, STRUCT.field) } : {}),
          ...dates,
          groups,
        });
        out.ids.set(e, id);
      } else if (kind === "project" && out.projects.length < STRUCT.projects) {
        // The whole heading is the name: certifications and other named entries land here too.
        const id = idFor(primary);
        out.projects.push({ id, name: clip(e.heading.trim(), STRUCT.field), ...dates, groups });
        out.ids.set(e, id);
      }
    }
  }
  for (const [e, id] of out.ids) out.byId.set(id, e);
  return out;
}

/** The roles (employer, title, dates, and their id and group names) of the model's experience entries. */
export function rolesFromModel(resume: Resume, max = STRUCT.roles): Role[] {
  return resumeEntries(resume).roles.slice(0, max);
}

/** Every labelled skills line in the resume, for `resume.skills`. */
export function skillsFromModel(resume: Resume): SkillLine[] {
  return resume.sections
    .flatMap((s) => s.blocks)
    .flatMap((b) => (b.kind === "skills" ? [b] : []))
    .slice(0, STRUCT.skills)
    .map((b) => ({
      label: clip(b.label, STRUCT.skillLabel),
      items: b.items.slice(0, STRUCT.skillItems).map((i) => clip(i, STRUCT.skillItem)),
    }));
}

/** The contact header (stored by the API, never sent to the model). */
export function headerFromModel(resume: Resume): ResumeHeaderInput {
  const h = resume.header;
  const out: ResumeHeaderInput = {};
  if (h.name.trim()) out.name = clip(h.name.trim(), 120);
  if (h.headline?.trim()) out.headline = clip(h.headline.trim(), 200);
  if (h.location?.trim()) out.location = clip(h.location.trim(), 120);
  if (h.email?.trim()) out.email = clip(h.email.trim(), 200);
  if (h.phone?.trim()) out.phone = clip(h.phone.trim(), 60);
  out.links = h.links
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, STRUCT.links)
    .map((l) => clip(l, STRUCT.link));
  return out;
}

/* --------------------------------------------------------- going out */

/** The lines and kinds the API derives for a structured section (same order). */
export function flatten(intro: string[], skills: SkillLine[], entries: Entry[]): string[] {
  const lines = [...intro, ...skills.map((s) => `${s.label}: ${s.items.join(", ")}`)];
  for (const e of entries) {
    if (e.heading) lines.push(e.heading);
    if (e.dates) lines.push(e.dates);
    lines.push(...e.bullets.map((b) => `- ${b}`));
    for (const g of e.groups) lines.push(g.name, ...g.bullets.map((b) => `- ${b}`));
  }
  return lines;
}

/**
 * A paragraph longer than a contract line (600) as several lines, split
 * between sentences, instead of cut off. Coming back, a section that was one
 * paragraph is joined again (see `mapStructured`).
 */
export function splitLong(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const out: string[] = [];
  let line = "";
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const next = line ? `${line} ${sentence}` : sentence;
    if (next.length <= max) line = next;
    else {
      if (line) out.push(line);
      line = sentence.length > max ? clip(sentence, max) : sentence;
    }
  }
  if (line) out.push(line);
  return out;
}

const bulletText = (b: Block) => clip(b.kind === "skills" ? blockLine(b) : b.text, STRUCT.line);

/** Finds the resume entry a draft entry is (same section kind, same heading), for its `ref`. */
function refFinder(entries: ResumeEntries) {
  const taken = new Set<string>();
  const pool = [...entries.ids].map(([e, id]) => ({ key: looseKey(e.heading), id }));
  return (heading: string): string => {
    const key = looseKey(heading);
    const hit = pool.find((p) => !taken.has(p.id) && p.key === key);
    if (!hit) return "";
    taken.add(hit.id);
    return hit.id;
  };
}

/**
 * The draft model as structured contract sections. Contact details are not a
 * section (they go in `resume.header`); only the headline is, as a plain
 * `header` section, so the rewrite may tailor it. `entries` come from the
 * resume (the original, not the draft), so draft entries carry its ids.
 */
export function sectionsFromModel(draft: Resume, resume: Resume = draft): Section[] {
  const used = new Map<string, number>([["header", 1]]);
  const out: Section[] = [];
  const ref = refFinder(resumeEntries(resume));
  const headline = draft.header.headline?.trim();
  if (headline) out.push({ id: "header", heading: "", lines: [clip(headline, STRUCT.line)] });
  for (const s of draft.sections) {
    const intro = s.blocks
      .filter((b) => b.kind !== "skills")
      .flatMap((b) =>
        b.kind === "paragraph" ? splitLong(b.text, STRUCT.line) : [clip(blockLine(b), STRUCT.line)],
      )
      .slice(0, STRUCT.intro);
    const skills: SkillLine[] = s.blocks
      .flatMap((b) => (b.kind === "skills" ? [b] : []))
      .slice(0, STRUCT.skills)
      .map((b) => ({
        label: clip(b.label, STRUCT.skillLabel),
        items: b.items.slice(0, STRUCT.skillItems).map((i) => clip(i, STRUCT.skillItem)),
      }));
    const entries: Entry[] = s.entries.slice(0, STRUCT.entries).map((e) => ({
      ref: e.heading.trim() ? ref(e.heading) : "",
      heading: clip(e.heading, STRUCT.entryHeading),
      dates: clip(e.dates ?? "", STRUCT.dates),
      bullets: e.blocks.slice(0, STRUCT.bullets).map(bulletText),
      groups: e.groups.slice(0, STRUCT.groups).map((g) => ({
        name: clip(g.name, STRUCT.groupName),
        bullets: g.blocks.slice(0, STRUCT.bullets).map(bulletText),
      })),
    }));
    out.push({
      id: sectionId(s.heading, used),
      heading: clip(s.heading, STRUCT.heading),
      lines: flatten(intro, skills, entries)
        .slice(0, STRUCT.sectionLines)
        .map((l) => clip(l, STRUCT.line)),
      intro,
      skills,
      entries,
    });
  }
  return out.slice(0, STRUCT.sections);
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

/** Whether a section carries the structured shape (the API sends `kinds` with it). */
export function isStructured(s: Section): boolean {
  return (
    Array.isArray(s.kinds) || Array.isArray(s.entries) || Array.isArray(s.intro) || Array.isArray(s.skills)
  );
}

/** A returned bullet's block: the original's kind when the text is unchanged, else the container's usual kind. */
function returnedBlock(text: string, container: Block[] | undefined, fallback: Block["kind"]): Block {
  const bare = text.replace(BULLET, "").trim();
  const same = container?.find((b) => b.kind !== "skills" && b.text === bare);
  const kind = same ? same.kind : usualKind(container, fallback);
  return kind === "paragraph" ? { kind: "paragraph", text: bare } : { kind: "bullet", text: bare };
}

/**
 * A structured version section on top of its original: entries found by `ref`
 * (then by heading) keep the original heading, dates and group names, so the
 * layout is the original's; bullets come from the version.
 */
function mapStructured(
  s: Section,
  out: ResumeSection,
  guide: ResumeSection | undefined,
  byId: Map<string, ResumeEntry>,
) {
  // Intro lines: "- x" is a bullet, anything else a paragraph (the contract's rule).
  const intro: { kind: "bullet" | "paragraph"; text: string }[] = [];
  for (const line of s.intro ?? []) {
    const text = line.replace(BULLET, "").trim();
    if (text) intro.push(/^\s*- /.test(line) ? { kind: "bullet", text } : { kind: "paragraph", text });
  }
  // A section that was one paragraph (a summary, split by `splitLong` to fit) stays one paragraph.
  const onePara = guide?.blocks.length === 1 && guide.blocks[0]?.kind === "paragraph";
  if (onePara && intro.length > 1 && intro.every((b) => b.kind === "paragraph"))
    out.blocks.push({
      kind: "paragraph",
      text: intro.map((b) => b.text).join(" "),
    });
  else out.blocks.push(...intro);
  for (const k of s.skills ?? []) out.blocks.push({ kind: "skills", label: k.label, items: [...k.items] });
  for (const e of s.entries ?? []) {
    const original = (e.ref ? byId.get(e.ref) : undefined) ?? findEntry(e.heading, guide);
    const heading = original?.heading ?? e.heading;
    const dates = original ? original.dates : e.dates || undefined;
    const container = original?.blocks.length ? original.blocks : original?.groups[0]?.blocks;
    const entry: ResumeEntry = {
      heading,
      ...(dates ? { dates } : {}),
      blocks: e.bullets.map((b) => returnedBlock(b, container, "bullet")),
      groups: e.groups.map((g) => {
        const known =
          original?.groups.find((x) => looseKey(x.name) === looseKey(g.name)) ??
          guide?.entries.flatMap((x) => x.groups).find((x) => looseKey(x.name) === looseKey(g.name));
        return {
          name: known?.name ?? g.name,
          blocks: g.bullets.map((b) => returnedBlock(b, known?.blocks, "bullet")),
        };
      }),
    };
    out.entries.push(entry);
  }
}

/**
 * An AI version's sections on top of the original resume: header details from
 * the original (a new headline is taken if the version has one), sections in
 * the version's order. Structured sections map by entry `ref`; plain ones
 * (versions made before structured sections, or by an older API) have their
 * roles and groups matched by text.
 */
export function modelFromSections(sections: Section[], guide: Resume): MappedVersion {
  const notes: string[] = [];
  const header = { ...guide.header, links: [...guide.header.links], extra: [...guide.header.extra] };
  const out: ResumeSection[] = [];
  const taken = new Set<ResumeSection>();
  const { byId } = resumeEntries(guide);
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
    const structured = isStructured(s);
    if (!s.heading && current) {
      if (structured) mapStructured(s, current.out, current.guide, byId);
      else mapLines(s.lines, current.out, current.guide, notes);
      return;
    }
    const g = guideFor(s, guide, taken);
    if (g) taken.add(g);
    const section: ResumeSection = { heading: s.heading || g?.heading || s.id, blocks: [], entries: [] };
    out.push(section);
    current = { out: section, guide: g };
    if (structured) mapStructured(s, section, g, byId);
    else mapLines(s.lines, section, g, notes);
  });

  return { resume: { header, sections: out }, notes };
}
