/**
 * A best-effort `Resume` model from a plain-text resume, so a plain draft can
 * still become a PDF. Template markdown goes through `parseTemplate` instead
 * (`modelFromAny` picks). Pure functions.
 */
import { emptyHeader, type Block, type Resume, type ResumeEntry, type ResumeSection } from "./model";
import { parseResume } from "./resume";
import { isTemplate, parseTemplate, readContact, splitItems } from "./template";
import { BULLET, squash } from "./terms";

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const ONE_DATE = `(?:${MONTH}\\s+|\\d{1,2}\\/)?(?:19|20)\\d{2}`;
const DATES = new RegExp(`${ONE_DATE}(?:\\s*(?:-|–|—|to)\\s*(?:${ONE_DATE}|present|current|now))?`, "i");

/** A line that is only dates ("Mar 2021 – Present", "2018"). */
export function isDateLine(line: string): boolean {
  const m = DATES.exec(line);
  return !!m && line.replace(m[0], "").replace(/[\s,|·()–—-]/g, "") === "";
}

/** "Engineer, Acme | 2019 – 2022" -> heading "Engineer, Acme", dates "2019 – 2022". */
function splitDates(line: string): { text: string; dates?: string } {
  const m = DATES.exec(line);
  if (!m || !/(?:19|20)\d{2}/.test(m[0])) return { text: line };
  const text = line
    .replace(m[0], "")
    .replace(/[\s,|·–—-]+$|^[\s,|·–—-]+/g, "")
    .replace(/\s{2,}/g, " ");
  return text ? { text, dates: m[0].trim() } : { text: "", dates: m[0].trim() };
}

const LABELLED = /^([^:,]{1,40}):\s+(.+)$/;

function lineBlock(line: string, skills: boolean): Block {
  const bullet = BULLET.test(line);
  const text = squash(line.replace(BULLET, ""));
  const labelled = LABELLED.exec(text);
  if (skills && labelled)
    return { kind: "skills", label: labelled[1].trim(), items: splitItems(labelled[2]) };
  return bullet ? { kind: "bullet", text } : { kind: "paragraph", text };
}

export function modelFromPlain(text: string): Resume {
  const parsed = parseResume(text);
  const header = emptyHeader();
  const sections: ResumeSection[] = [];
  const lines = parsed.lines;

  for (const s of parsed.sections) {
    const body: number[] = [];
    for (let i = s.start; i <= s.end; i++) if (lines[i]?.trim()) body.push(i);
    if (s.kind === "header") {
      for (const i of body) {
        const line = squash(lines[i]);
        if (!header.name) header.name = line;
        else if (!header.headline && !/@|\d{3}|\|/.test(line)) header.headline = line;
        else readContact(line, header);
      }
      continue;
    }
    const section: ResumeSection = { heading: s.heading, blocks: [], entries: [] };
    sections.push(section);
    const skills = s.kind === "skills";

    if (s.kind === "experience") {
      const starts = new Map(parsed.entries.map((e) => [e.line, e]));
      let entry: ResumeEntry | null = null;
      let inHeader = false;
      for (const i of body) {
        const line = lines[i];
        if (starts.has(i)) {
          entry = { heading: "", blocks: [], groups: [] };
          section.entries.push(entry);
          inHeader = true;
        }
        if (!entry) {
          section.blocks.push(lineBlock(line, false));
          continue;
        }
        if (inHeader && !BULLET.test(line)) {
          const { text: rest, dates } = splitDates(squash(line));
          if (dates && !entry.dates) entry.dates = dates;
          if (rest) entry.heading = entry.heading ? `${entry.heading} | ${rest}` : rest;
          continue;
        }
        inHeader = false;
        entry.blocks.push(lineBlock(line, false));
      }
      continue;
    }

    // Summary text wraps over lines: one paragraph. Elsewhere each line stands alone.
    for (const i of body) {
      const block = lineBlock(lines[i], skills);
      const last = section.blocks.at(-1);
      if (s.kind === "summary" && block.kind === "paragraph" && last?.kind === "paragraph")
        last.text = `${last.text} ${block.text}`;
      else section.blocks.push(block);
    }
  }
  return { header, sections };
}

/** The model for any resume text: template markdown parsed, plain text read best-effort. */
export function modelFromAny(text: string): Resume {
  return isTemplate(text) ? parseTemplate(text).resume : modelFromPlain(text);
}
