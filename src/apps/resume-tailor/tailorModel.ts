/**
 * The tailored draft for template input, built on the `Resume` model: a
 * confirmed bullet goes under the entry or group the user picked, and a
 * confirmed skill joins the labelled skills line it belongs to. The draft text
 * is the model as template markdown again, so untouched parts stay exactly as
 * written. Pure functions. Nothing is added unless the user answered Yes.
 */
import type { Category } from "./dictionary";
import {
  buildBullet,
  suggestionsFor,
  type Answers,
  type Draft,
  type GapQuestion,
  type Insertion,
} from "./draft";
import type { Keyword, PostingAnalysis } from "./extract";
import {
  allBlocks,
  sectionRole,
  type Block,
  type Resume,
  type ResumeSection,
  type SectionRole,
} from "./model";
import type { ParsedResume } from "./resume";
import { parseTemplate, serializeTemplate } from "./template";

/** Words in a skills label that suit each dictionary category. */
const LABEL_HINTS: Partial<Record<Category, RegExp>> = {
  language: /language/i,
  frontend: /front|web|client|interface|(?<![a-z])ui(?![a-z])/i,
  backend: /back|api|server|architecture|framework/i,
  data: /data|database|storage|analytic|\bml\b|machine|ai\b|llm/i,
  cloud: /cloud|devops|infra|platform/i,
  devops: /devops|infra|cloud|\bci\b|platform|ops\b|deploy/i,
  testing: /test|quality|\bqa\b/i,
  security: /secur/i,
  design: /design|\bux\b/i,
  tool: /tool|devops|platform/i,
  practice: /practice|method|process|engineering|development/i,
  business: /business|product|domain/i,
  soft: /soft|people|leader|communication/i,
};

type SkillLine = Extract<Block, { kind: "skills" }>;

/** The labelled skills line a new skill belongs on, or null when there is none. */
export function skillLineFor(keyword: Keyword, lines: SkillLine[]): SkillLine | null {
  if (lines.length === 0) return null;
  const hint = LABEL_HINTS[keyword.category as Category];
  return (
    (hint && lines.find((l) => hint.test(l.label))) ??
    lines.find((l) => /other|additional|more|tools/i.test(l.label)) ??
    lines[lines.length - 1]
  );
}

const SECTION_FOR: Record<string, { role: SectionRole; name: string }> = {
  skills: { role: "skills", name: "Skills" },
  projects: { role: "projects", name: "Projects" },
  certifications: { role: "certifications", name: "Certifications" },
  education: { role: "education", name: "Education" },
};

function sectionFor(resume: Resume, role: SectionRole, name: string): ResumeSection {
  const found = [...resume.sections].reverse().find((s) => sectionRole(s.heading) === role);
  if (found) return found;
  const section: ResumeSection = { heading: name, blocks: [], entries: [] };
  resume.sections.push(section);
  return section;
}

/** Where a new bullet goes inside a section: after its last section-level block. */
function sectionBlocks(section: ResumeSection): Block[] {
  if (section.entries.length === 0) return section.blocks;
  const last = section.entries[section.entries.length - 1];
  const group = last.groups.at(-1);
  return group ? group.blocks : last.blocks;
}

export function buildTemplateDraft(
  resumeText: string,
  posting: PostingAnalysis,
  questions: GapQuestion[],
  answers: Answers,
  parsed: ParsedResume,
): Draft {
  const resume = parseTemplate(resumeText).resume;
  const insertions: Insertion[] = [];
  const confirmed = questions.filter((q) => answers[q.id]?.choice === "yes");

  const skillSections = resume.sections.filter((s) => sectionRole(s.heading) === "skills");
  const skillLines = skillSections.flatMap(allBlocks).filter((b): b is SkillLine => b.kind === "skills");
  const listed = new Set(
    skillSections
      .flatMap(allBlocks)
      .flatMap((b) => (b.kind === "skills" ? b.items : b.text.split(/\s*,\s*/)))
      .map((s) => s.trim().toLowerCase()),
  );

  // Every confirmed hard skill joins the skills list, wherever its bullet goes.
  const toList: Keyword[] = [];
  for (const q of confirmed) {
    const target = answers[q.id].target;
    if (
      (q.keyword.kind === "skill" || target === "skills") &&
      !listed.has(q.keyword.asWritten.toLowerCase())
    ) {
      listed.add(q.keyword.asWritten.toLowerCase());
      toList.push(q.keyword);
    }
  }

  // Entries and groups by the source line the question's target names.
  const byLine = new Map<number, Block[]>();
  for (const s of resume.sections)
    for (const e of s.entries) {
      if (e.line !== undefined) byLine.set(e.line, e.blocks);
      for (const g of e.groups) if (g.line !== undefined) byLine.set(g.line, g.blocks);
    }

  for (const q of confirmed) {
    const answer = answers[q.id];
    const target = answer.target;
    if (target === "skills") {
      insertions.push({ keywordId: q.id, target, text: q.keyword.asWritten });
      continue;
    }
    const text = buildBullet(q.keyword, answer.detail);
    insertions.push({ keywordId: q.id, target, text: `- ${text}` });
    let blocks: Block[] | undefined;
    if (target.startsWith("entry:")) {
      const line = Number(target.slice("entry:".length));
      blocks = byLine.get(line);
      // A stale target (the resume changed): the first experience entry, else Experience.
      if (!blocks) {
        const exp = sectionFor(resume, "experience", "Experience");
        const first = exp.entries[0];
        blocks = first ? (first.groups[0]?.blocks ?? first.blocks) : exp.blocks;
      }
    } else {
      const { role, name } = SECTION_FOR[target];
      blocks = sectionBlocks(sectionFor(resume, role, name));
    }
    blocks.push({ kind: "bullet", text });
  }

  const skillsAdded = toList.map((k) => k.asWritten);
  for (const keyword of toList) {
    const line = skillLineFor(keyword, skillLines);
    if (line) {
      line.items.push(keyword.asWritten);
      continue;
    }
    const section = sectionFor(resume, "skills", "Skills");
    const paragraph = section.blocks.find((b) => b.kind === "paragraph");
    if (paragraph && paragraph.kind === "paragraph")
      paragraph.text = `${paragraph.text.replace(/[\s,;.]+$/, "")}, ${keyword.asWritten}`;
    else section.blocks.push({ kind: "paragraph", text: keyword.asWritten });
  }

  return {
    text: serializeTemplate(resume).trimEnd(),
    insertions,
    skillsAdded,
    suggestions: suggestionsFor(posting, parsed),
  };
}
