/**
 * Every fixed word on the page, plus the question templates. This page is
 * public: no hosts, ports, paths, service names or private details.
 * `parts.test.ts` checks every string and every file in this folder.
 */
import type { Importance, Keyword } from "./extract";

export const INTRO =
  "Paste a resume and a job posting. I'll show what an applicant tracking system (ATS) is likely to look for, what your resume already covers, and help you fill the gaps honestly.";

export const HOW_IT_WORKS = {
  title: "How it works",
  lead: "I built this to tailor my own resume to each job I apply for. It runs entirely in your browser: nothing you paste is uploaded or sent anywhere.",
  steps: [
    "It reads the posting with fixed rules: a dictionary of common skills, tools and certifications (with aliases like JS for JavaScript), the title, seniority, years and education, and phrases the posting repeats.",
    "It looks for each of those in your resume, alias-aware, and shows where it found them.",
    "For each gap it asks you a question. Only what you confirm goes into the draft, in the posting's own wording.",
    "It checks the format for things that trip up an ATS, then builds a draft you can edit, copy or download.",
  ],
  privacy: "Your resume is saved in this browser only, so it's there next time. Clear it any time.",
};

/** "Try an example": loads the fictional text in `sample.ts`. */
export const SAMPLE = {
  try: "Try an example",
  clear: "Clear example",
  note: "Showing sample data: a made-up resume and job posting. Nothing is saved while the example is on, and your own saved resume is untouched.",
  resumeNote: "Sample data. Not saved.",
};

export const STEPS = {
  resume: {
    title: "My resume",
    label: "Resume, as plain text or in the template format",
    hint: "Paste the text of your resume. For a clean PDF at the end, use the template format.",
    note: "Stays in your browser. Nothing is uploaded.",
    clear: "Clear saved resume",
    cleared: "Saved resume cleared.",
    noStorage: "This browser isn't letting the page save, so your resume will be gone when you leave.",
    template: "Start from template",
    templateBusy: "Clear the box to start from the template.",
    detected: (sections: number, entries: number) =>
      `Template format: ${sections} section${sections === 1 ? "" : "s"}, ${entries} entr${entries === 1 ? "y" : "ies"}.`,
    warnings: (n: number) => `${n} line${n === 1 ? "" : "s"} to look at`,
    line: "Line",
  },
  posting: {
    title: "Job description",
    label: "Job posting",
    hint: "Paste the whole posting, including the requirements.",
  },
  ats: {
    title: "What ATS will look for",
    empty: "Paste a job posting to see what it asks for.",
    jobTitle: "Job title",
    seniority: "Seniority",
    years: "Experience",
    education: "Education",
    skills: "Skills, tools and technologies",
    certifications: "Certifications",
    phrases: "Repeated key phrases",
    none: "None found",
    notFound: "Not found",
  },
  match: {
    title: "Match",
    empty: "Paste both your resume and a posting to see the match.",
    scoreLabel: "Estimated match",
    scoreNote:
      "An estimate from weighted keyword overlap (required items count most). No real ATS scores exactly like this.",
    withDraft: "With your confirmed answers",
    covered: "Covered",
    missing: "Missing",
    noneCovered: "Nothing yet.",
    noneMissing: "Nothing missing. Nice.",
    foundIn: "Found in",
    line: "line",
  },
  questions: {
    title: "Questions for the gaps",
    empty: "No gaps to ask about.",
    lead: "Answer only what's true. A Yes becomes a suggested line in the draft; No and Skip add nothing.",
    yes: "Yes",
    no: "No",
    skip: "Skip",
    target: "Add it under",
    preview: "Suggested line",
    skillsPreview: "Added to your Skills list",
    more: (n: number) => `Show ${n} more question${n === 1 ? "" : "s"}`,
    fewer: "Show fewer questions",
    moreRegion: "More questions",
  },
  checks: {
    title: "ATS format checks",
    empty: "Paste your resume to check its format.",
    pass: "Looks good",
    warn: "Take a look",
  },
  draft: {
    title: "Tailored draft",
    empty: "Paste both your resume and a posting to build a draft.",
    label: "Draft (you can edit it here)",
    suggestions: "Suggestions",
    copy: "Copy",
    copied: "Draft copied.",
    copyFailed: "Couldn't copy. Select the text and copy it by hand.",
    txt: "Download .txt",
    md: "Download .md",
    pdf: "Download PDF",
    making: "Making PDF…",
    pdfFailed: "Couldn't make the PDF. Try the .txt or .md download.",
    templateLabel: "Draft, in the template format (you can edit it here)",
    edited: "You've edited the draft. New answers won't change it until you rebuild.",
    rebuild: "Rebuild draft",
    added: "added",
  },
};

/** "Template format": the rules behind "Start from template". */
export const TEMPLATE_HELP = {
  title: "Template format",
  lead: "Write your resume in this simple format and the draft keeps its structure, all the way to a PDF.",
  rules: [
    "A header block between two --- lines: name, headline, location, email, phone and links.",
    "## Section for each section: Summary, Technical Skills, Professional Experience, and so on.",
    "### Company | Job title for each role, with its dates in italics on the next line: _Mar 2021 – Present_.",
    "#### Group to split a role's bullets into groups (optional).",
    "- A bullet for each achievement, and - **Label:** a, b, c for a skills line.",
    "Plain paragraphs for free text, like your summary. Keep a blank line between blocks.",
  ],
};

export const IMPORTANCE_LABELS: Record<Importance, string> = {
  required: "Required",
  preferred: "Preferred",
  mentioned: "Mentioned",
};

export const TARGET_LABELS = {
  entry: "Experience",
  skills: "Skills",
  projects: "Projects",
  certifications: "Certifications",
  education: "Education",
};

/** The question for one missing item, in the posting's own wording. */
export function questionFor(keyword: Keyword): { prompt: string; detailLabel: string } {
  const term = keyword.asWritten;
  const asks =
    keyword.importance === "required"
      ? "asks for"
      : keyword.importance === "preferred"
        ? "would like"
        : "mentions";
  switch (keyword.kind) {
    case "certification":
      return {
        prompt: `The posting ${asks} ${term}. Do you hold it?`,
        detailLabel: "When did you earn it? (optional)",
      };
    case "education":
      return {
        prompt: `The posting ${asks} a ${term}. Do you have one?`,
        detailLabel: "Which degree, and where?",
      };
    case "phrase":
      return {
        prompt: `The posting mentions "${term}" ${keyword.count} times. Have you done this? Where, and what did you do?`,
        detailLabel: "Where, and what did you do?",
      };
    default:
      return {
        prompt: `The posting ${asks} ${term}. Have you used it? Where, and what did you do?`,
        detailLabel: "Where, and what did you do?",
      };
  }
}

export const STATUS = {
  idle: "",
  summary: (score: number, missing: number) =>
    `Estimated match ${score} percent. ${missing === 0 ? "Nothing missing." : `${missing} item${missing === 1 ? "" : "s"} missing.`}`,
};

/** Every fixed human-readable string (the leak test reads these). */
export function allText(): string[] {
  const nested = (value: unknown): string[] =>
    typeof value === "string"
      ? [value]
      : value && typeof value === "object"
        ? Object.values(value).flatMap(nested)
        : [];
  return [
    INTRO,
    ...nested(SAMPLE),
    ...nested(HOW_IT_WORKS),
    ...nested(STEPS),
    ...nested(TEMPLATE_HELP),
    ...Object.values(IMPORTANCE_LABELS),
    ...Object.values(TARGET_LABELS),
  ];
}
