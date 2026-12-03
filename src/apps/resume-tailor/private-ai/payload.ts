/**
 * Turns the keyword step's result (tailor.ts) into a `newJob` for the API,
 * within the contract's limits. Pure functions.
 */
import type { Answers } from "../draft";
import { parseResume, type ParsedResume } from "../resume";
import { tailor, type TailorResult } from "../tailor";
import { parseTemplate } from "../template";
import { headerFromModel, resumeEntries, sectionsFromModel, skillsFromModel } from "./structure";
import { BULLET } from "../terms";
import type { NewJob, NewQuestion, ResumeInput, Role, Section } from "./types";

export const LIMITS = {
  jobs: 10,
  text: 120,
  posting: 15000,
  resume: 20000,
  minText: 30,
  roles: 30,
  roleField: 200,
  keywords: 200,
  keyword: 80,
  sections: 30,
  sectionLines: 200,
  /** The per-section limit of APIs from before structured sections (see `legacyJob`). */
  legacySectionLines: 60,
  line: 600,
  heading: 120,
  questions: 40,
  aliases: 20,
  prompt: 500,
  answer: 2000,
} as const;

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max).trimEnd() : s);

const DATES =
  /((?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?(?:19|20)\d{2}\s*(?:[-–—]|to)\s*(?:(?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?(?:19|20)\d{2}|present|current|now)|(?:[A-Z][a-z]{2,8}\.?\s+)?(?:19|20)\d{2})/i;

/** Splits an entry header into title and employer ("Engineer, Acme", "Engineer at Acme", "Acme | Engineer"). */
function splitTitle(line: string): { title: string; employer: string } {
  for (const sep of [" at ", ", ", " | ", " — ", " – ", " - ", " · "]) {
    const i = line.lastIndexOf(sep);
    if (i > 0) return { title: line.slice(0, i).trim(), employer: line.slice(i + sep.length).trim() };
  }
  return { title: "", employer: line.trim() };
}

/** The resume's roles (employer, title, dates) from its experience entries. */
export function rolesOf(parsed: ParsedResume): Role[] {
  return parsed.entries.slice(0, LIMITS.roles).flatMap((entry) => {
    const header: string[] = [];
    for (let i = entry.line; i <= entry.insertAfter && header.length < 2; i++) {
      const line = parsed.lines[i]?.trim() ?? "";
      if (line && !BULLET.test(parsed.lines[i])) header.push(line);
    }
    let dates = "";
    const rest: string[] = [];
    for (const line of header) {
      const m = DATES.exec(line);
      if (m && !dates) {
        dates = m[0].trim();
        const left = line.replace(m[0], "").replace(/[\s,|·–—-]+$|^[\s,|·–—-]+/g, "");
        if (left) rest.push(left);
      } else rest.push(line);
    }
    if (rest.length === 0) return [];
    const { title, employer } = splitTitle(rest[0]);
    if (!employer) return [];
    return [
      {
        employer: clip(employer, LIMITS.roleField),
        ...(title ? { title: clip(title, LIMITS.roleField) } : {}),
        ...(dates ? { dates: clip(dates, LIMITS.roleField) } : {}),
      },
    ];
  });
}

/** The draft text as plain sections: ids from the section kind, blank lines dropped, sections over `maxLines` split. */
export function draftSections(text: string, maxLines: number = LIMITS.sectionLines): Section[] {
  const parsed = parseResume(text);
  const used = new Map<string, number>();
  const id = (base: string) => {
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
  const out: Section[] = [];
  for (const s of parsed.sections) {
    const lines = parsed.lines
      .slice(s.start, s.end + 1)
      .map((l) => clip(l.trim(), LIMITS.line))
      .filter(Boolean);
    const base = s.kind === "header" ? "header" : s.kind;
    if (lines.length === 0 && !s.heading) continue;
    for (let i = 0; i === 0 || i < lines.length; i += maxLines) {
      out.push({
        id: id(base),
        heading: i === 0 ? clip(s.heading, LIMITS.heading) : "",
        lines: lines.slice(i, i + maxLines),
      });
    }
  }
  return out.slice(0, LIMITS.sections);
}

function aliasesOf(terms: { loose: string[]; exact: string[] }, key: string): string[] {
  const seen = new Set([key.toLowerCase()]);
  const out: string[] = [];
  for (const t of [...terms.loose, ...terms.exact]) {
    const v = clip(t.trim(), LIMITS.text);
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push(v);
  }
  return out.slice(0, LIMITS.aliases);
}

export interface JobSource {
  resume: string;
  posting: string;
  result: TailorResult;
  answers?: Answers;
  company?: string;
  title?: string;
}

/** One `newJob`: posting, resume (text + roles), keywords, coverage, draft sections, gap questions. */
export function buildNewJob({ resume, posting, result, answers = {}, company, title }: JobSource): NewJob {
  const parsed = parseResume(resume);
  const questions: NewQuestion[] = result.questions.slice(0, LIMITS.questions).map((q) => {
    const a = answers[q.id];
    const answer =
      a?.choice === "yes"
        ? { has: true, text: clip(a.detail.trim(), LIMITS.answer) }
        : a?.choice === "no"
          ? { has: false, text: "" }
          : undefined;
    return {
      topic: clip(q.keyword.label, LIMITS.text),
      key: clip(q.keyword.id, LIMITS.text),
      aliases: aliasesOf(q.keyword.terms, q.keyword.id),
      prompt: clip(q.prompt, LIMITS.prompt),
      ...(answer ? { answer } : {}),
    };
  });
  const labels = (items: { keyword: { label: string } }[]) =>
    items.slice(0, LIMITS.keywords).map((i) => clip(i.keyword.label, LIMITS.keyword));
  const jobTitle = (title ?? "").trim() || result.keywords.title || "";
  const text = clip(resume.trim(), LIMITS.resume);
  let resumeInput: ResumeInput;
  let sections: Section[];
  if (parsed.markdown) {
    // Template input: the resume's entries (with ids), skills and header, and the draft as
    // structured sections whose entries reference those ids.
    const model = parseTemplate(resume).resume;
    const { roles, projects, education } = resumeEntries(model);
    resumeInput = {
      text,
      roles,
      projects,
      education,
      skills: skillsFromModel(model),
      header: headerFromModel(model),
    };
    sections = sectionsFromModel(parseTemplate(result.draft.text).resume, model);
  } else {
    resumeInput = { text, roles: rolesOf(parsed) };
    sections = draftSections(result.draft.text);
  }
  return {
    ...(company?.trim() ? { company: clip(company.trim(), LIMITS.text) } : {}),
    ...(jobTitle ? { title: clip(jobTitle, LIMITS.text) } : {}),
    posting: clip(posting.trim(), LIMITS.posting),
    resume: resumeInput,
    keywords: { matched: labels(result.coverage.covered), missing: labels(result.coverage.missing) },
    coverage: { score: result.coverage.score, draftScore: result.draftCoverage.score },
    draft: { sections },
    questions,
  };
}

/**
 * The same job for an API from before structured sections, which takes plain
 * sections of at most 60 lines. It ignores the new resume fields, so only the
 * draft changes: each section's (derived) lines, split as that API needs.
 */
export function legacyJob(job: NewJob): NewJob {
  const used = new Set<string>();
  const unique = (base: string) => {
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base.slice(0, 36)}-${n}`;
    used.add(id);
    return id;
  };
  const max = LIMITS.legacySectionLines;
  const sections: Section[] = [];
  for (const s of job.draft.sections)
    for (let i = 0; i === 0 || i < s.lines.length; i += max)
      sections.push({
        id: unique(s.id),
        heading: i === 0 ? s.heading : "",
        lines: s.lines.slice(i, i + max),
      });
  return { ...job, draft: { sections: sections.slice(0, LIMITS.sections) } };
}

/** A posting pasted in the batch form, run through the same keyword step against the saved resume. */
export function jobFromPosting(resume: string, posting: string, company = "", title = ""): NewJob {
  return buildNewJob({ resume, posting, result: tailor(resume, posting), company, title });
}

/** Why a job can't be sent yet, or null. */
export function sendProblem(resume: string, posting: string): string | null {
  if (resume.trim().length < LIMITS.minText) return "Add your resume first (at least 30 characters).";
  if (posting.trim().length < LIMITS.minText) return "Add the job posting first (at least 30 characters).";
  if (resume.trim().length > LIMITS.resume) return "The resume is over 20,000 characters.";
  if (posting.trim().length > LIMITS.posting) return "The posting is over 15,000 characters.";
  return null;
}
