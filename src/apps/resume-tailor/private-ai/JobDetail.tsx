import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { ApiError } from "@/api/client";
import { Button, Field, Input, Select } from "@/ui";
import { errorMessage, useAiApi } from "./api";
import { modelFromAny } from "../fromText";
import { pdfFileName } from "../model";
import { serializeTemplate } from "../template";
import { download } from "./download";
import {
  CAN,
  errorText,
  fileBase,
  gapText,
  jobName,
  jobProgress,
  KIND_LABELS,
  STATE_LABELS,
  versionText,
  warningNote,
  warningText,
  when,
} from "./labels";
import { QuestionCard } from "./QuestionCard";
import { modelFromSections } from "./structure";
import type { AnswerInput, Diff, JobDetail as Job, Section, Version } from "./types";

function SectionBody({ section }: { section: Section }) {
  return (
    <div className="rta-section">
      {section.heading && <h4 className="rta-section__heading">{section.heading}</h4>}
      {section.lines.map((line, i) => (
        <p key={i} className="rta-section__line" data-kind={section.kinds?.[i]}>
          {line}
        </p>
      ))}
    </div>
  );
}

function VersionView({
  job,
  version,
  onToast,
}: {
  job: Job;
  version: Version;
  onToast: (m: string) => void;
}) {
  const text = versionText(version.result.sections);
  const base = fileBase(job, version.n);
  // The version on the original resume's structure (roles, dates, groups), for the PDF and .md.
  const mapped = useMemo(
    () => modelFromSections(version.result.sections, modelFromAny(job.input.resume.text)),
    [version.result.sections, job.input.resume.text],
  );
  const [making, setMaking] = useState(false);
  const onPdf = async () => {
    setMaking(true);
    try {
      const { resumePdfBlob } = await import("../pdf");
      const blob = await resumePdfBlob(mapped.resume);
      download(pdfFileName(mapped.resume.header.name, job.company || job.title), blob, "application/pdf");
    } catch {
      onToast("Couldn't make the PDF. Download the .md instead.");
    } finally {
      setMaking(false);
    }
  };
  const sectionName = (id: string | null) =>
    id ? (version.result.sections.find((s) => s.id === id)?.heading ?? id) : "";
  return (
    <div className="rta-version">
      <div className="rta-actions">
        <Button
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => onToast(`Copied version ${version.n}.`),
              () => onToast("Couldn't copy. Select the text instead."),
            )
          }
        >
          Copy
        </Button>
        <Button variant="secondary" onClick={() => download(`${base}.txt`, text, "text/plain")}>
          Download .txt
        </Button>
        <Button
          variant="secondary"
          onClick={() => download(`${base}.md`, serializeTemplate(mapped.resume), "text/markdown")}
        >
          Download .md
        </Button>
        <Button variant="secondary" onClick={() => void onPdf()} disabled={making}>
          {making ? "Making PDF…" : "Download PDF"}
        </Button>
      </div>
      {mapped.notes.length > 0 && (
        <ul className="rta-flags rta-muted">
          {mapped.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <div className="rta-doc" aria-label={`Version ${version.n} text`} role="document">
        {version.result.sections.map((s) => (
          <SectionBody key={s.id} section={s} />
        ))}
      </div>

      {version.warnings.length > 0 && (
        <div>
          <h4 className="rta-h4">Check these</h4>
          <ul className="rta-flags" data-tone="warn">
            {version.warnings.map((w, i) => (
              <li key={i}>
                <strong>{warningText(w.kind)}</strong>: {w.value}
                {w.sectionId && ` (${sectionName(w.sectionId)})`}
                {w.note && <span className="rta-muted"> {warningNote(w.kind, w.note)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {version.result.gapsRefused.length > 0 && (
        <div>
          <h4 className="rta-h4">Left out</h4>
          <ul className="rta-flags">
            {version.result.gapsRefused.map((g, i) => (
              <li key={i}>
                {g.requirement} <span className="rta-muted">({gapText(g.reason)})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {version.factsUsed.length > 0 && (
        <div>
          <h4 className="rta-h4">Facts used</h4>
          <ul className="rta-flags">
            {version.factsUsed.map((f, i) => (
              <li key={i}>
                <strong>{f.topic}</strong>: {f.has ? "Yes" : "No"}
                {f.text && `, ${f.text}`}{" "}
                <span className="rta-muted">({f.via === "context" ? "from My context" : "your answer"})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {version.result.notes.length > 0 && (
        <div>
          <h4 className="rta-h4">Notes</h4>
          <ul className="rta-flags">
            {version.result.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function DiffView({ job }: { job: Job }) {
  const api = useAiApi();
  const versions = job.versions;
  const last = versions.at(-1)?.n ?? 1;
  const [from, setFrom] = useState(versions.at(-2)?.n ?? 1);
  const [to, setTo] = useState(last);
  const [diff, setDiff] = useState<Diff | null>(null);
  const [error, setError] = useState("");

  if (versions.length < 2) return null;
  const compare = async () => {
    setError("");
    try {
      setDiff(await api.diff(job.id, from, to));
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const options = versions.map((v) => (
    <option key={v.n} value={v.n}>
      Version {v.n} ({KIND_LABELS[v.kind]})
    </option>
  ));
  return (
    <section className="rta-block" aria-labelledby="rta-compare">
      <h3 id="rta-compare" className="rta-h3">
        Compare versions
      </h3>
      <div className="rta-fields">
        <Field label="From">
          <Select value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {options}
          </Select>
        </Field>
        <Field label="To">
          <Select value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {options}
          </Select>
        </Field>
      </div>
      <div className="rta-actions">
        <Button variant="secondary" onClick={() => void compare()} disabled={from === to}>
          Compare
        </Button>
      </div>
      {error && <p className="rta-error">{error}</p>}
      {diff && (
        <ul className="rta-diff" aria-label={`Changes from version ${diff.from} to ${diff.to}`}>
          {diff.sections.map((s) => (
            <li key={s.id} className="rta-diff__item" data-change={s.change}>
              <p className="rta-diff__head">
                <strong>{s.to?.heading || s.from?.heading || s.id}</strong>{" "}
                <span className="rta-badge" data-change={s.change}>
                  {s.change}
                </span>
              </p>
              {s.change === "changed" && s.from && s.to && (
                <div className="rta-diff__cols">
                  <div>
                    <p className="rta-muted">Version {diff.from}</p>
                    <SectionBody section={{ ...s.from, heading: "" }} />
                  </div>
                  <div>
                    <p className="rta-muted">Version {diff.to}</p>
                    <SectionBody section={{ ...s.to, heading: "" }} />
                  </div>
                </div>
              )}
              {s.change === "added" && s.to && <SectionBody section={{ ...s.to, heading: "" }} />}
              {s.change === "removed" && s.from && <SectionBody section={{ ...s.from, heading: "" }} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FeedbackForm({
  job,
  busy,
  run,
}: {
  job: Job;
  busy: boolean;
  run: (fn: () => Promise<Job>, ok: string) => Promise<ApiError | null>;
}) {
  const api = useAiApi();
  const id = useId();
  const [text, setText] = useState("");
  const [sections, setSections] = useState<string[]>([]);
  const [capped, setCapped] = useState(false);
  const [limit, setLimit] = useState(String(Math.min(50, job.maxRevisions + 5)));
  const current = job.versions.find((v) => v.n === job.currentVersion) ?? job.versions.at(-1);
  const atCap = capped || job.revisions >= job.maxRevisions;

  const submit = async (kind: "feedback" | "redo") => {
    const err = await run(
      () =>
        kind === "feedback"
          ? api.feedback(job.id, text.trim(), sections)
          : api.redo(job.id, text.trim(), sections),
      kind === "feedback" ? "Feedback sent. A revision is queued." : "Redo queued.",
    );
    if (!err) {
      setText("");
      setSections([]);
    } else if (err.code === "revision_cap") setCapped(true);
  };

  return (
    <section className="rta-block" aria-labelledby={`${id}-fb`}>
      <h3 id={`${id}-fb`} className="rta-h3">
        Feedback and redo
      </h3>
      <p className="rta-muted">
        <span className="num">
          {job.revisions} of {job.maxRevisions}
        </span>{" "}
        revisions used. Feedback revises the current version; Redo starts again from your resume. Feedback can
        change emphasis, order, length and wording, but can't add facts: a new fact comes back as a question.
      </p>
      <Field label="What should change?">
        <textarea
          className="ui-input rta-textarea"
          rows={3}
          maxLength={4000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      {current && current.result.sections.length > 0 && (
        <fieldset className="rta-sections">
          <legend className="ui-field__label">Aim at sections (optional)</legend>
          <div className="rta-choices">
            {current.result.sections.map((s) => (
              <label key={s.id} className="rta-choice">
                <input
                  type="checkbox"
                  checked={sections.includes(s.id)}
                  onChange={(e) =>
                    setSections((list) =>
                      e.target.checked ? [...list, s.id] : list.filter((x) => x !== s.id),
                    )
                  }
                />
                <span>{s.heading || (s.id === "header" ? "Top of resume" : s.id)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="rta-actions">
        <Button disabled={busy || !text.trim() || atCap} onClick={() => void submit("feedback")}>
          Send feedback
        </Button>
        <Button variant="secondary" disabled={busy || atCap} onClick={() => void submit("redo")}>
          Redo
        </Button>
      </div>
      {atCap && (
        <div className="rta-cap" role="status">
          <p>This job has used all its revisions. Raise the limit (up to 50) to ask for more.</p>
          <div className="rta-fields">
            <Field label="Revision limit">
              <Input
                type="number"
                min={job.revisions + 1}
                max={50}
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </Field>
          </div>
          <Button
            variant="secondary"
            disabled={busy || !(Number(limit) > job.revisions && Number(limit) <= 50)}
            onClick={() =>
              void run(() => api.patchJob(job.id, { maxRevisions: Number(limit) }), "Limit raised.").then(
                (err) => {
                  if (!err) setCapped(false);
                },
              )
            }
          >
            Raise limit
          </Button>
        </div>
      )}
    </section>
  );
}

export function JobDetail({
  jobId,
  changeSeq,
  onChanged,
  onDeleted,
  onToast,
}: {
  jobId: string;
  changeSeq: number | undefined;
  onChanged: () => void;
  onDeleted: () => void;
  onToast: (message: string) => void;
}) {
  const api = useAiApi();
  const [job, setJob] = useState<Job | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let live = true;
    api.job(jobId).then(
      (j) => {
        if (!live) return;
        setJob(j);
        setLoadError("");
      },
      (err) => {
        if (live) setLoadError(errorMessage(err));
      },
    );
    return () => {
      live = false;
    };
  }, [api, jobId, changeSeq]);

  useEffect(() => {
    setViewing(null);
    setConfirmDelete(false);
    setError("");
  }, [jobId]);

  const run = useCallback(
    async (fn: () => Promise<Job>, ok: string): Promise<ApiError | null> => {
      setBusy(true);
      setError("");
      try {
        setJob(await fn());
        onToast(ok);
        onChanged();
        return null;
      } catch (err) {
        setError(errorMessage(err));
        return err instanceof ApiError ? err : new ApiError(0, undefined, "");
      } finally {
        setBusy(false);
      }
    },
    [onChanged, onToast],
  );

  if (loadError && !job) return <p className="rta-error">{loadError}</p>;
  if (!job) return <p className="rta-muted">Loading the job…</p>;

  const s = job.state;
  const shown =
    job.versions.find((v) => v.n === (viewing ?? job.currentVersion)) ?? job.versions.at(-1) ?? null;
  const answer = (a: AnswerInput) =>
    void run(
      () => api.answer(job.id, [a]),
      s === "needs_answers" ? "Answer saved." : "Answer saved. Send feedback or redo to use it.",
    );

  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteJob(job.id);
      onToast("Job deleted.");
      onDeleted();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <article className="rta-detail" aria-labelledby="rta-detail-title">
      <header className="rta-detail__head">
        <h2 id="rta-detail-title" className="rta-h2" tabIndex={-1}>
          {jobName(job)}
        </h2>
        <p className="rta-detail__state">
          <span className="rta-state" data-state={s}>
            {STATE_LABELS[s]}
          </span>{" "}
          {s !== "failed" && (
            <span>
              {jobProgress({ ...job, questions: job.questions.length, versions: job.versions.length })}
            </span>
          )}
        </p>
        {s === "failed" && <p className="rta-error">{errorText(job.error)}</p>}
        <p className="rta-muted">Added {when(job.createdAt)}</p>
      </header>

      <div className="rta-actions">
        {CAN.done(s) && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void run(() => api.action(job.id, "done"), "Marked done.")}
          >
            Mark done
          </Button>
        )}
        {CAN.retry(s) && (
          <Button
            disabled={busy}
            onClick={() => void run(() => api.action(job.id, "retry"), "Queued again.")}
          >
            Retry
          </Button>
        )}
        {CAN.cancel(s) && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void run(() => api.action(job.id, "cancel"), "Cancelled.")}
          >
            Cancel job
          </Button>
        )}
        {CAN.archive(s) && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void run(() => api.action(job.id, "archive"), "Archived.")}
          >
            Archive
          </Button>
        )}
        {!confirmDelete && (
          <Button variant="danger" disabled={busy} onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        )}
      </div>
      {confirmDelete && (
        <div className="rta-confirm" role="alertdialog" aria-labelledby="rta-confirm-text">
          <p id="rta-confirm-text">
            Delete this job, its versions and history now? This can't be undone. Your saved facts stay.
          </p>
          <div className="rta-actions">
            <Button variant="danger" disabled={busy} onClick={() => void remove()}>
              Yes, delete it
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmDelete(false)} autoFocus>
              Keep it
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p className="rta-error" role="alert">
          {error}
        </p>
      )}

      {job.notes.length > 0 && (
        <section className="rta-block" aria-label="Notes from the analysis">
          <h3 className="rta-h3">Notes from the analysis</h3>
          <ul className="rta-flags">
            {job.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      {job.questions.length > 0 && (
        <section className="rta-block" aria-labelledby="rta-q-title">
          <h3 id="rta-q-title" className="rta-h3">
            Questions
          </h3>
          <ul className="rta-questions">
            {job.questions.map((q) => (
              <QuestionCard key={q.id} question={q} canAnswer={CAN.answer(s)} busy={busy} onSubmit={answer} />
            ))}
          </ul>
          {CAN.rewriteNow(s) && (
            <div className="rta-actions">
              <Button
                disabled={busy}
                onClick={() => void run(() => api.rewriteNow(job.id), "Rewrite queued.")}
              >
                Rewrite now
              </Button>
              <span className="rta-muted">Open questions are skipped and left out.</span>
            </div>
          )}
        </section>
      )}

      {job.versions.length > 0 ? (
        <>
          <section className="rta-block" aria-labelledby="rta-v-title">
            <h3 id="rta-v-title" className="rta-h3">
              Versions
            </h3>
            <ol className="rta-versions">
              {[...job.versions].reverse().map((v) => (
                <li
                  key={v.n}
                  className="rta-versions__item"
                  aria-current={v.n === shown?.n ? "true" : undefined}
                >
                  <div className="rta-versions__text">
                    <p className="rta-versions__title">
                      <span className="num">v{v.n}</span> {KIND_LABELS[v.kind]}
                      {v.n === job.currentVersion && <span className="rta-badge"> current</span>}
                    </p>
                    <p className="rta-muted">
                      {when(v.createdAt)}
                      {v.model && ` · ${v.model}`}
                    </p>
                    {v.feedback && <p className="rta-versions__fb">“{v.feedback.text}”</p>}
                  </div>
                  <div className="rta-actions">
                    {v.n !== shown?.n && (
                      <Button variant="secondary" onClick={() => setViewing(v.n)}>
                        View v{v.n}
                      </Button>
                    )}
                    {v.n !== job.currentVersion && (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          void run(() => api.makeCurrent(job.id, v.n), `Version ${v.n} is now current.`)
                        }
                      >
                        Make v{v.n} current
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {shown && (
            <section className="rta-block" aria-labelledby="rta-shown-title">
              <h3 id="rta-shown-title" className="rta-h3">
                Version {shown.n}
              </h3>
              <VersionView job={job} version={shown} onToast={onToast} />
            </section>
          )}
          <DiffView key={job.versions.length} job={job} />
          {CAN.feedback(s) && <FeedbackForm job={job} busy={busy} run={run} />}
        </>
      ) : (
        <p className="rta-muted">No versions yet. The first one appears here when the rewrite finishes.</p>
      )}
    </article>
  );
}
