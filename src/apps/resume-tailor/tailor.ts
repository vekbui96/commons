/**
 * The whole pipeline as one pure function with one structured result, so a
 * later step can consume it as-is: keywords, coverage, questions and answers,
 * format checks and the draft.
 */
import { formatChecks, type FormatCheck } from "./checks";
import { buildDraft, questionsFor, type Answers, type Draft, type GapQuestion } from "./draft";
import { analysePosting, type PostingAnalysis } from "./extract";
import { matchResume, type Coverage } from "./match";
import { parseResume } from "./resume";
import { buildTemplateDraft } from "./tailorModel";

export interface TailorResult {
  version: 1;
  keywords: PostingAnalysis;
  coverage: Coverage;
  /** Coverage of the draft, after confirmed answers. */
  draftCoverage: Coverage;
  questions: GapQuestion[];
  /** Only answers to questions that are still open. */
  answers: Answers;
  checks: FormatCheck[];
  draft: Draft;
}

export function tailor(resume: string, posting: string, answers: Answers = {}): TailorResult {
  const parsed = parseResume(resume);
  const keywords = analysePosting(posting);
  const coverage = matchResume(resume, keywords, parsed);
  const questions = questionsFor(coverage.missing, parsed);
  const open = Object.fromEntries(questions.filter((q) => answers[q.id]).map((q) => [q.id, answers[q.id]]));
  // Template markdown: the draft is built on the structured model; plain text line by line.
  const draft = parsed.markdown
    ? buildTemplateDraft(resume, keywords, questions, open, parsed)
    : buildDraft(resume, keywords, questions, open, parsed);
  return {
    version: 1,
    keywords,
    coverage,
    draftCoverage: matchResume(draft.text, keywords),
    questions,
    answers: open,
    checks: formatChecks(resume, keywords.title, parsed),
    draft,
  };
}
