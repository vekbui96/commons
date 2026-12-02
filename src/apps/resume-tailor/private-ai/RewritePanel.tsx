import { useState } from "react";
import { Button, Field, Input } from "@/ui";
import type { Answers } from "../draft";
import type { TailorResult } from "../tailor";
import { errorMessage, useAiApi } from "./api";
import { TITLE } from "./labels";
import { buildNewJob, jobFromPosting, LIMITS, sendProblem } from "./payload";

export interface TailorSource {
  resume: string;
  posting: string;
  result: TailorResult;
  answers: Answers;
}

interface BatchItem {
  key: number;
  company: string;
  title: string;
  posting: string;
}

let nextKey = 1;
const blank = (): BatchItem => ({ key: nextKey++, company: "", title: "", posting: "" });

/** "Rewrite with AI" under the keyword steps: send this result as a job, or several postings at once. */
export function RewritePanel({
  source,
  onSent,
}: {
  source: TailorSource;
  onSent: (jobIds: string[]) => void;
}) {
  const api = useAiApi();
  const [company, setCompany] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [batch, setBatch] = useState<BatchItem[]>(() => [blank()]);

  const problem = sendProblem(source.resume, source.posting);
  const filled = batch.filter((b) => b.posting.trim());
  const batchProblem =
    source.resume.trim().length < LIMITS.minText
      ? "Add your resume above first."
      : filled.length === 0
        ? "Paste at least one posting."
        : (filled.map((b) => sendProblem(source.resume, b.posting)).find(Boolean) ?? null);

  const send = async (jobs: Parameters<typeof api.createJobs>[0], after?: () => void) => {
    setBusy(true);
    setError("");
    try {
      const res = await api.createJobs(jobs);
      after?.();
      onSent(res.jobs.map((j) => j.id));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const update = (key: number, patch: Partial<BatchItem>) =>
    setBatch((list) => list.map((b) => (b.key === key ? { ...b, ...patch } : b)));

  return (
    <section className="rta-send" aria-labelledby="rta-send-title">
      <h2 id="rta-send-title" className="rta-h2">
        {TITLE}
      </h2>
      <p className="rta-muted">
        Saves this posting as a job on your server with your resume, the keyword match, the draft and your
        answers. A rewrite runs one job at a time, and nothing new is added to your resume unless you confirm
        it.
      </p>
      <div className="rta-fields">
        <Field label="Company (optional)">
          <Input value={company} maxLength={120} onChange={(e) => setCompany(e.target.value)} />
        </Field>
        <Field label="Job title (optional)">
          <Input
            value={title}
            maxLength={120}
            placeholder={source.result.keywords.title ?? ""}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
      </div>
      {problem && <p className="rta-muted">{problem}</p>}
      <div className="rta-actions">
        <Button
          disabled={busy || problem !== null}
          onClick={() =>
            void send([buildNewJob({ ...source, company, title })], () => {
              setCompany("");
              setTitle("");
            })
          }
        >
          {TITLE}
        </Button>
      </div>

      <details className="rta-batch">
        <summary className="rta-batch__summary">Add several postings (up to 10)</summary>
        <p className="rta-muted">
          Each posting is matched against the resume above and saved as its own job.
        </p>
        <ol className="rta-batch__list">
          {batch.map((b, i) => (
            <li key={b.key} className="rta-batch__item">
              <div className="rta-fields">
                <Field label={`Company ${i + 1} (optional)`}>
                  <Input
                    value={b.company}
                    maxLength={120}
                    onChange={(e) => update(b.key, { company: e.target.value })}
                  />
                </Field>
                <Field label={`Job title ${i + 1} (optional)`}>
                  <Input
                    value={b.title}
                    maxLength={120}
                    onChange={(e) => update(b.key, { title: e.target.value })}
                  />
                </Field>
              </div>
              <Field label={`Posting ${i + 1}`}>
                <textarea
                  className="ui-input rta-textarea rta-textarea--posting"
                  rows={5}
                  value={b.posting}
                  onChange={(e) => update(b.key, { posting: e.target.value })}
                />
              </Field>
              {batch.length > 1 && (
                <Button
                  variant="secondary"
                  onClick={() => setBatch((list) => list.filter((x) => x.key !== b.key))}
                >
                  Remove posting {i + 1}
                </Button>
              )}
            </li>
          ))}
        </ol>
        <div className="rta-actions">
          <Button
            variant="secondary"
            disabled={batch.length >= LIMITS.jobs}
            onClick={() => setBatch((list) => [...list, blank()])}
          >
            Add another posting
          </Button>
          <Button
            disabled={busy || batchProblem !== null}
            onClick={() =>
              void send(
                filled.map((b) => jobFromPosting(source.resume, b.posting, b.company, b.title)),
                () => setBatch([blank()]),
              )
            }
          >
            Send {filled.length === 1 ? "1 job" : `${filled.length} jobs`}
          </Button>
        </div>
        {batchProblem && filled.length > 0 && <p className="rta-muted">{batchProblem}</p>}
      </details>

      {error && (
        <p className="rta-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
