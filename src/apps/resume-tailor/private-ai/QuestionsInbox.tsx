import { useCallback, useEffect, useState } from "react";
import { Button } from "@/ui";
import { errorMessage, useAiApi } from "./api";
import { jobName } from "./labels";
import { QuestionCard } from "./QuestionCard";
import type { AnswerInput, JobDetail } from "./types";

/** Every job waiting on answers, with its questions. */
export function QuestionsInbox({
  changeSeq,
  onChanged,
  onOpenJob,
  onToast,
}: {
  changeSeq: number | undefined;
  onChanged: () => void;
  onOpenJob: (id: string) => void;
  onToast: (m: string) => void;
}) {
  const api = useAiApi();
  const [jobs, setJobs] = useState<JobDetail[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    api
      .jobs({ state: "needs_answers" })
      .then((r) => Promise.all(r.jobs.map((j) => api.job(j.id))))
      .then(
        (list) => {
          setJobs(list.filter((j) => j.state === "needs_answers"));
          setLoadError("");
        },
        (err) => setLoadError(errorMessage(err)),
      );
  }, [api]);

  useEffect(load, [load, changeSeq]);

  const run = async (jobId: string, fn: () => Promise<JobDetail>, ok: (job: JobDetail) => string) => {
    setBusy(jobId);
    setErrors((e) => ({ ...e, [jobId]: "" }));
    try {
      const job = await fn();
      setJobs((list) =>
        (list ?? []).map((j) => (j.id === jobId ? job : j)).filter((j) => j.state === "needs_answers"),
      );
      onToast(ok(job));
      onChanged();
    } catch (err) {
      setErrors((e) => ({ ...e, [jobId]: errorMessage(err) }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rta-inbox" aria-labelledby="rta-inbox-title">
      <h2 id="rta-inbox-title" className="rta-h2">
        Questions
      </h2>
      <p className="rta-muted">
        Answer what you can. Yes needs a detail or two; nothing you don't confirm goes into the rewrite. When
        nothing is left open, the rewrite is queued; Rewrite now skips what's still open.
      </p>
      {loadError && !jobs && <p className="rta-error">{loadError}</p>}
      {jobs && jobs.length === 0 && (
        <p className="rta-empty-note">No questions waiting. You're all caught up.</p>
      )}
      {jobs?.map((job) => {
        const shown = job.questions.filter((q) => q.status === "open" || q.status === "context");
        const open = job.questions.filter((q) => q.status === "open").length;
        return (
          <section key={job.id} className="rta-block" aria-labelledby={`rta-inbox-${job.id}`}>
            <div className="rta-inbox__head">
              <h3 id={`rta-inbox-${job.id}`} className="rta-h3">
                {jobName(job)}
              </h3>
              <button type="button" className="rta-link" onClick={() => onOpenJob(job.id)}>
                Open job
              </button>
            </div>
            <p className="rta-muted">
              <span className="num">{open}</span> open
            </p>
            <ul className="rta-questions">
              {shown.map((q) => (
                <QuestionCard
                  key={q.id}
                  question={q}
                  canAnswer
                  busy={busy === job.id}
                  onSubmit={(a: AnswerInput) =>
                    void run(
                      job.id,
                      () => api.answer(job.id, [a]),
                      (j) =>
                        j.state === "needs_answers"
                          ? "Answer saved."
                          : "Answer saved. The rewrite is queued.",
                    )
                  }
                />
              ))}
            </ul>
            {errors[job.id] && (
              <p className="rta-error" role="alert">
                {errors[job.id]}
              </p>
            )}
            <div className="rta-actions">
              <Button
                disabled={busy === job.id}
                onClick={() =>
                  void run(
                    job.id,
                    () => api.rewriteNow(job.id),
                    () => "Rewrite queued.",
                  )
                }
              >
                Rewrite now
              </Button>
            </div>
          </section>
        );
      })}
    </section>
  );
}
