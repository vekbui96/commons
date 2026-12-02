import { useEffect, useRef, useState } from "react";
import { Button } from "@/ui";
import { errorMessage, useAiApi } from "./api";
import { JobDetail } from "./JobDetail";
import { jobName, jobProgress, STATE_LABELS, STATE_ORDER, when } from "./labels";
import type { Counts, JobState, JobSummary } from "./types";

type Filter = "all" | JobState;

/** Job list (state chips, queue position, wait reason) beside the open job on wide screens. */
export function JobsView({
  changeSeq,
  selected,
  onSelect,
  onChanged,
  onToast,
}: {
  changeSeq: number | undefined;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChanged: () => void;
  onToast: (m: string) => void;
}) {
  const api = useAiApi();
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const [counts, setCounts] = useState<Counts>({});
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const detailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    api.jobs({ archived: true }).then(
      (r) => {
        if (!live) return;
        setJobs(r.jobs);
        setCounts(r.counts ?? {});
        setLoadError("");
      },
      (err) => {
        if (live) setLoadError(errorMessage(err));
      },
    );
    return () => {
      live = false;
    };
  }, [api, changeSeq]);

  // Move focus to the opened job so keyboard and screen reader users land on it.
  useEffect(() => {
    if (selected) detailRef.current?.querySelector<HTMLElement>("h2")?.focus();
  }, [selected]);

  const visible = (jobs ?? []).filter((j) =>
    filter === "all" ? j.state !== "archived" : j.state === filter,
  );
  const total = (jobs ?? []).filter((j) => j.state !== "archived").length;
  const chips = STATE_ORDER.filter((s) => (counts[s] ?? 0) > 0);

  return (
    <div className="rta-jobs" data-open={selected ? "true" : undefined}>
      <section className="rta-jobs__list" aria-labelledby="rta-jobs-title">
        <h2 id="rta-jobs-title" className="rta-h2">
          Jobs
        </h2>
        {jobs && jobs.length > 0 && (
          <div className="rta-filter" role="group" aria-label="Filter by state">
            <button
              type="button"
              className="rta-filter__chip"
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
            >
              All <span className="num">{total}</span>
            </button>
            {chips.map((s) => (
              <button
                key={s}
                type="button"
                className="rta-filter__chip"
                data-state={s}
                aria-pressed={filter === s}
                onClick={() => setFilter(s)}
              >
                {STATE_LABELS[s]} <span className="num">{counts[s]}</span>
              </button>
            ))}
          </div>
        )}
        {loadError && !jobs && <p className="rta-error">{loadError}</p>}
        {!jobs && !loadError && <p className="rta-muted">Loading jobs…</p>}
        {jobs && jobs.length === 0 && (
          <p className="rta-empty-note">
            No jobs yet. Paste a resume and a posting in Tailor, then choose Rewrite with AI.
          </p>
        )}
        {jobs && jobs.length > 0 && visible.length === 0 && (
          <p className="rta-muted">Nothing in this state.</p>
        )}
        <ul className="rta-joblist">
          {visible.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                className="rta-jobrow"
                aria-current={j.id === selected ? "true" : undefined}
                onClick={() => onSelect(j.id)}
              >
                <span className="rta-jobrow__name">{jobName(j)}</span>
                <span className="rta-jobrow__meta">
                  <span className="rta-state" data-state={j.state}>
                    {STATE_LABELS[j.state]}
                  </span>
                  <span>{jobProgress(j)}</span>
                </span>
                <span className="rta-jobrow__date">Updated {when(j.updatedAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="rta-jobs__detail" ref={detailRef}>
        {selected ? (
          <>
            <Button variant="secondary" className="rta-back" onClick={() => onSelect(null)}>
              Back to jobs
            </Button>
            <JobDetail
              jobId={selected}
              changeSeq={changeSeq}
              onChanged={onChanged}
              onDeleted={() => {
                onSelect(null);
                onChanged();
              }}
              onToast={onToast}
            />
          </>
        ) : (
          jobs &&
          jobs.length > 0 && (
            <p className="rta-muted rta-jobs__hint">Pick a job to see its versions and questions.</p>
          )
        )}
      </div>
    </div>
  );
}
