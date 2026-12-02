/**
 * The resume template format (template markdown) <-> the `Resume` model.
 *
 *   front matter        name, headline, location, email, phone, links
 *   ## Section          a section
 *   ### A | B           an entry ("Company | Title", or a project name)
 *   _Start – End_       the entry's date line, right under it
 *   #### Group          a bullet group inside an entry
 *   - bullet            a bullet
 *   - **Label:** a, b   a labelled list line (skills)
 *   plain paragraph     free text
 *
 * Lossless for anything that follows the rules (comments aside), tolerant of
 * messy input, and every line it can't place comes back as a warning.
 * Pure functions.
 */
import {
  emptyHeader,
  type Block,
  type Resume,
  type ResumeEntry,
  type ResumeGroup,
  type ResumeHeader,
  type ResumeSection,
} from "./model";

export interface TemplateWarning {
  /** 1-based line number in the input. */
  line: number;
  message: string;
}

export interface ParsedTemplate {
  resume: Resume;
  warnings: TemplateWarning[];
}

/** The blank template behind "Start from template". */
export const BLANK_TEMPLATE = `---
name: Your Name
headline: Job Title | Focus Area
location: City, ST
email: you@example.com
phone: 555-0100
links:
  - linkedin.com/in/yourname
  - github.com/yourname
---

<!--
Resume template rules:
  ## Section            a section (Summary, Technical Skills, Professional Experience, ...)
  ### A | B             an entry: "Company | Job title", or a project name
  _Start – End_         the date line, right under an entry. "Present" for current roles
  #### Group            an optional bullet group inside an entry
  - bullet              one achievement per bullet
  - **Label:** a, b, c  a labelled list line (skills)
  plain paragraph       free text (Summary)
Keep one blank line between blocks.
-->

## Summary

Two to four sentences: years of experience, what you build, the stack, and what you focus on.

## Technical Skills

- **Category:** Skill, Skill, Skill
- **Category:** Skill, Skill, Skill

## Professional Experience

### Company | Job Title
_Mon YYYY – Present_

#### Optional bullet group

- What you did, how, and the result (a number if you have one).
- What you did, how, and the result.

### Company | Job Title
_Mon YYYY – Mon YYYY_

- What you did, how, and the result.

## Projects

### Project name

- What it does and what you built.

## Education

### School | Degree, Field
_YYYY_

## Licenses & Certifications

- Certification
- Certification
`;

const HEADER_KEYS = ["name", "headline", "location", "email", "phone"] as const;
type HeaderKey = (typeof HEADER_KEYS)[number];

const BOM = new RegExp(`^${String.fromCharCode(0xfeff)}`);
const FRONT_MATTER = /^\s*---[ \t]*\n/;

/** True when the text looks like template markdown rather than a plain-text resume. */
export function isTemplate(text: string): boolean {
  const t = text.replace(/\r\n?/g, "\n");
  if (FRONT_MATTER.test(t.replace(BOM, "")) && /^\s*name\s*:/m.test(t.split(/\n---[ \t]*(\n|$)/)[0] ?? ""))
    return true;
  const h2 = t.match(/^##[ \t]+\S/gm)?.length ?? 0;
  const h3 = t.match(/^###[ \t]+\S/gm)?.length ?? 0;
  return h2 >= 2 || (h2 >= 1 && h3 >= 1);
}

function unquote(value: string): string {
  const v = value.trim();
  return /^(["']).*\1$/.test(v) && v.length >= 2 ? v.slice(1, -1) : v;
}

/** Splits a list on commas that are not inside brackets: "A (B, C), D" -> ["A (B, C)", "D"]. */
export function splitItems(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of list) {
    if ("([{".includes(ch)) depth++;
    if (")]}".includes(ch)) depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === ";") && depth === 0) {
      out.push(current);
      current = "";
    } else current += ch;
  }
  out.push(current);
  return out.map((s) => s.trim()).filter(Boolean);
}

const BULLET_LINE = /^\s{0,3}(?:[-*+•▪●◦‣]|\d{1,2}[.)])\s+(.*)$/;
const SKILL_LINE = /^\*\*([^*]+?):\*\*\s*(.*)$|^\*\*([^*]+?)\*\*\s*:\s*(.*)$/;
const DATE_LINE = /^(?:_([^_].*?)_|\*([^*].*?)\*)$/;
const HEADING = /^(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/;
const DATE_WORDS =
  /^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}(?:\s*(?:-|–|—|to)\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}|present|current|now))?$/i;

/** A list line as a block: a labelled skills line or a bullet. */
function listBlock(text: string): Block {
  const m = SKILL_LINE.exec(text.trim());
  if (m) {
    const label = (m[1] ?? m[3] ?? "").trim();
    const items = splitItems(m[2] ?? m[4] ?? "");
    return { kind: "skills", label, items };
  }
  return { kind: "bullet", text: text.trim() };
}

interface FrontMatterResult {
  header: ResumeHeader;
  /** Index of the first body line. */
  next: number;
  found: boolean;
}

function readFrontMatter(lines: string[], warn: (line: number, message: string) => void): FrontMatterResult {
  const header = emptyHeader();
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  if (lines[i]?.replace(BOM, "").trim() !== "---") return { header, next: 0, found: false };
  const start = i;
  i++;
  let listKey: string | null = null;
  for (; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (line === "---" || line === "...") return { header, next: i + 1, found: true };
    if (/^##?\s/.test(line)) {
      warn(start + 1, "The header block (---) is never closed. Add a line with --- after it.");
      return { header, next: i, found: true };
    }
    if (!line || line.startsWith("#")) continue;
    const item = /^-\s+(.*)$/.exec(line);
    if (item && listKey) {
      if (listKey === "links") header.links.push(unquote(item[1]));
      else header.extra.push({ key: listKey, value: unquote(item[1]) });
      continue;
    }
    const kv = /^([A-Za-z][\w -]*?)\s*:\s*(.*)$/.exec(line);
    if (!kv) {
      warn(i + 1, `Couldn't read this header line: "${line}". Use "field: value".`);
      continue;
    }
    const key = kv[1].toLowerCase();
    const value = kv[2].trim();
    listKey = null;
    if (key === "links" || key === "link") {
      if (!value) listKey = "links";
      else if (/^\[.*\]$/.test(value))
        header.links.push(...splitItems(value.slice(1, -1)).map(unquote).filter(Boolean));
      else header.links.push(unquote(value));
    } else if ((HEADER_KEYS as readonly string[]).includes(key)) {
      header[key as HeaderKey] = unquote(value);
    } else {
      if (!value) listKey = kv[1];
      else header.extra.push({ key: kv[1], value: unquote(value) });
      warn(i + 1, `Unknown header field "${kv[1]}": kept, but not shown on the resume.`);
    }
  }
  warn(start + 1, "The header block (---) is never closed. Add a line with --- after it.");
  return { header, next: lines.length, found: true };
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE = /^\+?[\d\s().-]{7,}$/;
const LINK = /^(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)+\/\S*$|^(?:https?:\/\/)\S+$/i;

/** "City | email | phone | link" pieces into header fields. */
export function readContact(line: string, header: ResumeHeader): void {
  for (const raw of line.split(/\s*[|·•]\s*/)) {
    const piece = raw.trim();
    if (!piece) continue;
    if (EMAIL.test(piece) && !header.email) header.email = piece;
    else if (PHONE.test(piece) && !header.phone) header.phone = piece;
    else if (LINK.test(piece)) header.links.push(piece);
    else if (!header.location) header.location = piece;
    else header.links.push(piece);
  }
}

export function parseTemplate(input: string): ParsedTemplate {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const warnings: TemplateWarning[] = [];
  const warn = (line: number, message: string) => warnings.push({ line, message });
  const front = readFrontMatter(lines, warn);
  const header = front.header;
  const sections: ResumeSection[] = [];

  const st: {
    section: ResumeSection | null;
    entry: ResumeEntry | null;
    group: ResumeGroup | null;
    /** The block a following line may continue (paragraph text, or an indented bullet line). */
    open: Block | null;
  } = { section: null, entry: null, group: null, open: null };
  /** True right after an entry heading (blank lines aside), where the date line goes. */
  let dateSlot = false;
  let inComment = false;
  let preamble = !front.found;

  const container = (): Block[] => {
    if (st.group) return st.group.blocks;
    if (st.entry) return st.entry.blocks;
    if (!st.section) {
      st.section = { heading: "", blocks: [], entries: [] };
      sections.push(st.section);
    }
    return st.section.blocks;
  };
  const startSection = (heading: string, line: number) => {
    st.section = { heading, blocks: [], entries: [], line };
    sections.push(st.section);
    st.entry = null;
    st.group = null;
  };
  const startEntry = (heading: string, line: number) => {
    if (!st.section) {
      warn(line + 1, `"${heading}" comes before any ## section. Put it under a section.`);
      startSection("", line);
    }
    st.entry = { heading, blocks: [], groups: [], line };
    st.section!.entries.push(st.entry);
    st.group = null;
    dateSlot = true;
  };

  for (let i = front.next; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();

    if (inComment) {
      if (line.includes("-->")) inComment = false;
      continue;
    }
    if (line.startsWith("<!--")) {
      if (!line.includes("-->")) inComment = true;
      continue;
    }
    if (!line) {
      st.open = st.open?.kind === "paragraph" ? null : st.open;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      st.open = null;
      const level = heading[1].length;
      const text = heading[2].trim();
      if (preamble && level === 1 && !header.name) {
        header.name = text;
        continue;
      }
      preamble = false;
      dateSlot = false;
      if (level === 1) {
        warn(i + 1, `"# ${text}" is a level-1 heading; treated as a ## section.`);
        startSection(text, i);
      } else if (level === 2) startSection(text, i);
      else if (level === 3) startEntry(text, i);
      else if (!st.entry) {
        warn(i + 1, `"${"#".repeat(level)} ${text}" is a group outside an entry; treated as a ### entry.`);
        startEntry(text, i);
        dateSlot = false;
      } else {
        if (level > 4) warn(i + 1, `"${"#".repeat(level)}" is deeper than ####; treated as a group.`);
        st.group = { name: text, blocks: [], line: i };
        st.entry.groups.push(st.group);
      }
      continue;
    }

    // Lines above the first st.section in a resume without a header block: contact details.
    if (preamble) {
      if (!header.name) header.name = line.replace(/^\*\*(.*)\*\*$/, "$1");
      else if (!header.headline && !EMAIL.test(line) && !/\d{3}/.test(line)) header.headline = line;
      else readContact(line, header);
      continue;
    }

    const date = DATE_LINE.exec(line);
    if (dateSlot && st.entry && !st.entry.dates) {
      dateSlot = false;
      if (date) {
        st.entry.dates = (date[1] ?? date[2]).trim();
        continue;
      }
      if (DATE_WORDS.test(line)) {
        st.entry.dates = line;
        warn(i + 1, `Took "${line}" as the dates. Write it in italics: _${line}_.`);
        continue;
      }
    }
    dateSlot = false;

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
      warn(i + 1, "A horizontal rule (---) inside the resume was left out.");
      st.open = null;
      continue;
    }

    const bullet = BULLET_LINE.exec(raw);
    if (bullet) {
      const block = listBlock(bullet[1]);
      container().push(block);
      st.open = block.kind === "bullet" ? block : null;
      continue;
    }

    // An indented line right after a bullet continues it.
    if (st.open?.kind === "bullet" && /^\s{2,}\S/.test(raw)) {
      st.open.text = `${st.open.text} ${line}`;
      continue;
    }

    if (/^\|.*\|$/.test(line)) warn(i + 1, "Tables aren't supported; this row is kept as plain text.");
    else if (/^!\[/.test(line)) warn(i + 1, "Images aren't supported; this line is kept as plain text.");
    else if (/^<\/?[a-z][^>]*>/i.test(line))
      warn(i + 1, "HTML isn't supported; this line is kept as plain text.");
    else if (date) warn(i + 1, "An italic line that isn't right under a ### entry is kept as plain text.");

    if (st.open?.kind === "paragraph") {
      st.open.text = `${st.open.text} ${line}`;
      continue;
    }
    const block: Block = { kind: "paragraph", text: line };
    container().push(block);
    st.open = block;
  }

  if (!header.name) warn(1, "No name found. Add a header block with name: Your Name.");
  return { resume: { header, sections }, warnings };
}

/* ---------------------------------------------------------------- serialize */

function blockChunks(blocks: Block[]): string[][] {
  const chunks: string[][] = [];
  let list: string[] | null = null;
  for (const b of blocks) {
    if (b.kind === "paragraph") {
      list = null;
      chunks.push([b.text]);
      continue;
    }
    const line = b.kind === "skills" ? `- **${b.label}:** ${b.items.join(", ")}` : `- ${b.text}`;
    if (!list) {
      list = [];
      chunks.push(list);
    }
    list.push(line);
  }
  return chunks;
}

function frontMatter(h: ResumeHeader): string[] {
  const out = ["---", `name: ${h.name}`];
  for (const key of HEADER_KEYS.slice(1)) {
    const value = h[key];
    if (value) out.push(`${key}: ${value}`);
  }
  if (h.links.length) out.push("links:", ...h.links.map((l) => `  - ${l}`));
  for (const { key, value } of h.extra) out.push(`${key}: ${value}`);
  out.push("---");
  return out;
}

/** The model as template markdown. `parseTemplate(serializeTemplate(r))` gives `r` back. */
export function serializeTemplate(resume: Resume): string {
  const chunks: string[][] = [frontMatter(resume.header)];
  for (const s of resume.sections) {
    if (s.heading) chunks.push([`## ${s.heading}`]);
    chunks.push(...blockChunks(s.blocks));
    for (const e of s.entries) {
      chunks.push(e.dates ? [`### ${e.heading}`, `_${e.dates}_`] : [`### ${e.heading}`]);
      chunks.push(...blockChunks(e.blocks));
      for (const g of e.groups) {
        chunks.push([`#### ${g.name}`]);
        chunks.push(...blockChunks(g.blocks));
      }
    }
  }
  return `${chunks.map((c) => c.join("\n")).join("\n\n")}\n`;
}

/** The model without source line numbers (for comparing two parses). */
export function stripLines(resume: Resume): Resume {
  return {
    header: resume.header,
    sections: resume.sections.map(({ heading, blocks, entries }) => ({
      heading,
      blocks,
      entries: entries.map(({ heading: h, dates, blocks: b, groups }) => ({
        heading: h,
        ...(dates !== undefined ? { dates } : {}),
        blocks: b,
        groups: groups.map(({ name, blocks: gb }) => ({ name, blocks: gb })),
      })),
    })),
  };
}
