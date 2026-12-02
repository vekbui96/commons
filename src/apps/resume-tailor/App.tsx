import { useDeferredValue, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Button, Field, Select, Toast, useToast } from "@/ui";
import { CATEGORY_LABELS, type Category } from "./dictionary";
import {
  buildBullet,
  toMarkdown,
  type Answer,
  type Answers,
  type Choice,
  type GapQuestion,
  type Target,
} from "./draft";
import type { Keyword, PostingAnalysis } from "./extract";
import type { CoverageItem } from "./match";
import { HOW_IT_WORKS, IMPORTANCE_LABELS, INTRO, STATUS, STEPS, TARGET_LABELS } from "./parts";
import { parseResume, type ParsedResume } from "./resume";
import { clearResume, loadResume, saveResume } from "./storage";
import { tailor, type TailorResult } from "./tailor";
import "./resume-tailor.css";

/* ------------------------------------------------------------------ helpers */

function Step({ n, id, title, children }: { n: number; id: string; title: string; children: ReactNode }) {
  return (
    <section className="rt-step" aria-labelledby={id}>
      <h2 id={id} className="rt-step__title">
        <span className="rt-step__n num" aria-hidden="true">
          {n}
        </span>
        <span className="visually-hidden">Step {n}: </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rt-empty">{children}</p>;
}

function Tag({ importance }: { importance: Keyword["importance"] }) {
  if (importance === "mentioned") return null;
  return (
    <span className="rt-tag" data-importance={importance}>
      {IMPORTANCE_LABELS[importance]}
    </span>
  );
}

function download(name: string, text: string, type: string) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  } catch {
    // Some browsers (and test environments) cannot make files; nothing to clean up.
  }
}

/* -------------------------------------------------------- 3. What ATS wants */

function KeywordList({ items }: { items: Keyword[] }) {
  if (items.length === 0) return <p className="rt-muted">{STEPS.ats.none}</p>;
  return (
    <ul className="rt-chips">
      {items.map((k) => (
        <li key={k.id} className="rt-chip">
          {k.label}
          {k.kind === "phrase" && <span className="rt-chip__count num"> ×{k.count}</span>}
          <Tag importance={k.importance} />
        </li>
      ))}
    </ul>
  );
}

function AtsView({ posting }: { posting: PostingAnalysis }) {
  const groups = new Map<Category, Keyword[]>();
  for (const k of posting.skills)
    groups.set(k.category as Category, [...(groups.get(k.category as Category) ?? []), k]);
  const years = posting.years.length
    ? posting.years
        .map(
          (y) =>
            `${y.min}${y.max ? `–${y.max}` : "+"} years${y.importance === "mentioned" ? "" : ` (${IMPORTANCE_LABELS[y.importance].toLowerCase()})`}`,
        )
        .join("; ")
    : STEPS.ats.notFound;
  const s = STEPS.ats;
  return (
    <div className="rt-ats">
      <dl className="rt-facts">
        <div>
          <dt>{s.jobTitle}</dt>
          <dd>{posting.title ?? s.notFound}</dd>
        </div>
        <div>
          <dt>{s.seniority}</dt>
          <dd>{posting.seniority ? posting.seniority.level : s.notFound}</dd>
        </div>
        <div>
          <dt>{s.years}</dt>
          <dd>{years}</dd>
        </div>
        <div>
          <dt>{s.education}</dt>
          <dd>
            {posting.education.length
              ? posting.education
                  .map(
                    (e) =>
                      `${e.label}${e.importance === "mentioned" ? "" : ` (${IMPORTANCE_LABELS[e.importance].toLowerCase()})`}`,
                  )
                  .join("; ")
              : s.notFound}
          </dd>
        </div>
      </dl>
      <h3 className="rt-sub">{s.skills}</h3>
      {posting.skills.length === 0 ? (
        <p className="rt-muted">{s.none}</p>
      ) : (
        <div className="rt-groups">
          {[...groups].map(([category, items]) => (
            <div key={category} className="rt-group">
              <h4 className="rt-group__title">{CATEGORY_LABELS[category]}</h4>
              <KeywordList items={items} />
            </div>
          ))}
        </div>
      )}
      <h3 className="rt-sub">{s.certifications}</h3>
      <KeywordList items={posting.certifications} />
      <h3 className="rt-sub">{s.phrases}</h3>
      <KeywordList items={posting.phrases} />
    </div>
  );
}

/* ------------------------------------------------------------------ 4. Match */

function Score({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rt-score">
      <span className="rt-score__value num">{value ?? "–"}%</span>
      <span className="rt-score__label">{label}</span>
    </div>
  );
}

function MatchView({ result }: { result: TailorResult }) {
  const { coverage, draftCoverage } = result;
  const m = STEPS.match;
  const improved = draftCoverage.score !== coverage.score;
  return (
    <div className="rt-match">
      <div className="rt-scores">
        <Score label={m.scoreLabel} value={coverage.score} />
        {improved && <Score label={m.withDraft} value={draftCoverage.score} />}
      </div>
      <p className="rt-note">{m.scoreNote}</p>
      <div className="rt-columns">
        <div>
          <h3 className="rt-sub">
            {m.covered} <span className="num">({coverage.covered.length})</span>
          </h3>
          {coverage.covered.length === 0 ? (
            <p className="rt-muted">{m.noneCovered}</p>
          ) : (
            <ul className="rt-coverage">
              {coverage.covered.map((item) => (
                <CoveredRow key={item.keyword.id} item={item} />
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="rt-sub">
            {m.missing} <span className="num">({coverage.missing.length})</span>
          </h3>
          {coverage.missing.length === 0 ? (
            <p className="rt-muted">{m.noneMissing}</p>
          ) : (
            <ul className="rt-chips">
              {coverage.missing.map((item) => (
                <li key={item.keyword.id} className="rt-chip rt-chip--missing">
                  {item.keyword.label}
                  <Tag importance={item.keyword.importance} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function CoveredRow({ item }: { item: CoverageItem }) {
  return (
    <li className="rt-covered">
      <span className="rt-covered__name">
        {item.keyword.label} <Tag importance={item.keyword.importance} />
      </span>
      {item.places.map((place) => (
        <span key={place.line} className="rt-covered__place">
          {STEPS.match.foundIn} {place.section}, {STEPS.match.line} <span className="num">{place.line}</span>:
          “{place.excerpt}”
        </span>
      ))}
    </li>
  );
}

/* -------------------------------------------------------------- 5. Questions */

function targetOptions(question: GapQuestion, parsed: ParsedResume): { value: Target; label: string }[] {
  const entries = parsed.entries.map((e) => ({
    value: `entry:${e.line}` as Target,
    label: `${TARGET_LABELS.entry}: ${e.label}`,
  }));
  const sections: Target[] =
    question.keyword.kind === "certification"
      ? ["certifications", "projects"]
      : question.keyword.kind === "education"
        ? ["education", "certifications"]
        : ["skills", "projects"];
  const all = [
    ...entries,
    ...sections.map((value) => ({ value, label: TARGET_LABELS[value as keyof typeof TARGET_LABELS] })),
  ];
  if (!all.some((o) => o.value === question.defaultTarget))
    all.unshift({
      value: question.defaultTarget,
      label: TARGET_LABELS[question.defaultTarget as keyof typeof TARGET_LABELS] ?? question.defaultTarget,
    });
  return all;
}

function QuestionItem({
  question,
  answer,
  parsed,
  onChange,
}: {
  question: GapQuestion;
  answer: Answer | undefined;
  parsed: ParsedResume;
  onChange: (answer: Answer) => void;
}) {
  const id = useId();
  const current: Answer = answer ?? { choice: "skip", detail: "", target: question.defaultTarget };
  const chosen = answer?.choice;
  const q = STEPS.questions;
  const set = (patch: Partial<Answer>) => onChange({ ...current, ...patch });
  const preview =
    current.target === "skills" ? question.keyword.asWritten : buildBullet(question.keyword, current.detail);
  return (
    <li className="rt-question">
      <fieldset className="rt-question__set">
        <legend className="rt-question__prompt">
          {question.prompt} <Tag importance={question.keyword.importance} />
        </legend>
        <div className="rt-choices">
          {(["yes", "no", "skip"] as Choice[]).map((choice) => (
            <label key={choice} className="rt-choice">
              <input
                type="radio"
                name={`${id}-choice`}
                value={choice}
                checked={chosen === choice}
                onChange={() => set({ choice })}
              />
              <span>{q[choice]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {chosen === "yes" && (
        <div className="rt-question__more">
          <Field label={question.detailLabel}>
            <textarea
              className="ui-input rt-textarea rt-textarea--short"
              value={current.detail}
              onChange={(e) => set({ detail: e.target.value })}
              rows={2}
            />
          </Field>
          <Field label={q.target}>
            <Select value={current.target} onChange={(e) => set({ target: e.target.value as Target })}>
              {targetOptions(question, parsed).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <p className="rt-preview">
            <span className="rt-preview__label">
              {current.target === "skills" ? q.skillsPreview : q.preview}:
            </span>{" "}
            {preview}
          </p>
        </div>
      )}
    </li>
  );
}

/* --------------------------------------------------------------------- App */

export default function ResumeTailorApp() {
  const [resume, setResume] = useState(loadResume);
  const [posting, setPosting] = useState("");
  const [answers, setAnswers] = useState<Answers>({});
  const [storageOk, setStorageOk] = useState(true);
  const [edited, setEdited] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const { show, toast } = useToast();

  const deferredResume = useDeferredValue(resume);
  const deferredPosting = useDeferredValue(posting);
  const result = useMemo(
    () => tailor(deferredResume, deferredPosting, answers),
    [deferredResume, deferredPosting, answers],
  );
  const parsed = useMemo(() => parseResume(deferredResume), [deferredResume]);

  const hasResume = deferredResume.trim() !== "";
  const hasPosting = deferredPosting.trim() !== "";
  const both = hasResume && hasPosting;

  useEffect(() => {
    setStorageOk(saveResume(resume));
  }, [resume]);

  // Announce the result politely once typing settles, not on every keystroke.
  const score = result.coverage.score;
  const missing = result.coverage.missing.length;
  useEffect(() => {
    const timer = setTimeout(
      () => setStatus(both && score !== null ? STATUS.summary(score, missing) : STATUS.idle),
      900,
    );
    return () => clearTimeout(timer);
  }, [both, score, missing]);

  const draftText = edited ?? result.draft.text;

  const onClear = () => {
    clearResume();
    setResume("");
    setAnswers({});
    setEdited(null);
    show(STEPS.resume.cleared);
  };

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftText);
      show(STEPS.draft.copied, "ok");
    } catch {
      show(STEPS.draft.copyFailed, "warn");
    }
  };

  const r = STEPS.resume;
  const p = STEPS.posting;
  const d = STEPS.draft;

  return (
    <div className="rt">
      <div className="rt-top">
        <p className="rt-intro">{INTRO}</p>
        <details className="rt-how">
          <summary className="rt-how__summary">{HOW_IT_WORKS.title}</summary>
          <p>{HOW_IT_WORKS.lead}</p>
          <ol className="rt-how__steps">
            {HOW_IT_WORKS.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>{HOW_IT_WORKS.privacy}</p>
        </details>
      </div>

      <div className="rt-layout">
        <div className="rt-inputs">
          <Step n={1} id="rt-resume" title={r.title}>
            <Field label={r.label} hint={r.hint}>
              <textarea
                className="ui-input rt-textarea"
                value={resume}
                onChange={(e) => {
                  setResume(e.target.value);
                  setEdited(null);
                }}
                rows={14}
                spellCheck={false}
              />
            </Field>
            <p className="rt-note">{storageOk ? r.note : r.noStorage}</p>
            <div className="rt-actions">
              <Button variant="secondary" onClick={onClear} disabled={!resume}>
                {r.clear}
              </Button>
            </div>
          </Step>

          <Step n={2} id="rt-posting" title={p.title}>
            <Field label={p.label} hint={p.hint}>
              <textarea
                className="ui-input rt-textarea"
                value={posting}
                onChange={(e) => {
                  setPosting(e.target.value);
                  setEdited(null);
                }}
                rows={14}
                spellCheck={false}
              />
            </Field>
          </Step>
        </div>

        <div className="rt-results">
          <Step n={3} id="rt-ats" title={STEPS.ats.title}>
            {hasPosting ? <AtsView posting={result.keywords} /> : <Empty>{STEPS.ats.empty}</Empty>}
          </Step>

          <Step n={4} id="rt-match" title={STEPS.match.title}>
            {both ? <MatchView result={result} /> : <Empty>{STEPS.match.empty}</Empty>}
          </Step>

          <Step n={5} id="rt-questions" title={STEPS.questions.title}>
            {!both ? (
              <Empty>{STEPS.match.empty}</Empty>
            ) : result.questions.length === 0 ? (
              <Empty>{STEPS.questions.empty}</Empty>
            ) : (
              <>
                <p className="rt-note">{STEPS.questions.lead}</p>
                <ol className="rt-questions">
                  {result.questions.map((question) => (
                    <QuestionItem
                      key={question.id}
                      question={question}
                      answer={answers[question.id]}
                      parsed={parsed}
                      onChange={(answer) => setAnswers((prev) => ({ ...prev, [question.id]: answer }))}
                    />
                  ))}
                </ol>
              </>
            )}
          </Step>

          <Step n={6} id="rt-checks" title={STEPS.checks.title}>
            {hasResume ? (
              <ul className="rt-checks">
                {result.checks.map((check) => (
                  <li key={check.id} className="rt-check" data-status={check.status}>
                    <span className="rt-check__status">
                      {check.status === "pass" ? STEPS.checks.pass : STEPS.checks.warn}
                    </span>
                    <span className="rt-check__label">{check.label}</span>
                    <span className="rt-check__detail">{check.detail}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>{STEPS.checks.empty}</Empty>
            )}
          </Step>
        </div>
      </div>

      <Step n={7} id="rt-draft" title={d.title}>
        {!both ? (
          <Empty>{d.empty}</Empty>
        ) : (
          <div className="rt-draft">
            {result.draft.suggestions.length > 0 && (
              <div className="rt-suggestions">
                <h3 className="rt-sub">{d.suggestions}</h3>
                <ul>
                  {result.draft.suggestions.map((s) => (
                    <li key={s.id}>
                      {s.text} {s.value && <strong className="rt-suggestion__value">{s.value}</strong>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {edited !== null && (
              <div className="rt-edited">
                <p className="rt-note">{d.edited}</p>
                <Button variant="secondary" onClick={() => setEdited(null)}>
                  {d.rebuild}
                </Button>
              </div>
            )}
            <Field label={d.label}>
              <textarea
                className="ui-input rt-textarea rt-textarea--draft"
                value={draftText}
                onChange={(e) => setEdited(e.target.value)}
                rows={24}
                spellCheck
              />
            </Field>
            <div className="rt-actions">
              <Button onClick={onCopy}>{d.copy}</Button>
              <Button
                variant="secondary"
                onClick={() => download("tailored-resume.txt", draftText, "text/plain")}
              >
                {d.txt}
              </Button>
              <Button
                variant="secondary"
                onClick={() => download("tailored-resume.md", toMarkdown(draftText), "text/markdown")}
              >
                {d.md}
              </Button>
            </div>
          </div>
        )}
      </Step>

      <div className="visually-hidden" role="status" aria-live="polite">
        {status}
      </div>
      <Toast {...toast} />
    </div>
  );
}
