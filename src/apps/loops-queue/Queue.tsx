import { cx } from "@/ui";
import {
  columns,
  jobReason,
  nextUp,
  parkedJobs,
  shortRepo,
  type Column,
  type Job,
  type QueueMode,
} from "./view";

const COLUMN_TITLE: Record<Column, string> = {
  queued: "Queued",
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const COLUMN_EMPTY: Record<Column, string> = {
  queued: "Nothing waiting.",
  running: "Nothing running.",
  done: "Nothing finished yet.",
  failed: "No failures.",
};

function JobItem({ job, mode, next, now }: { job: Job; mode: QueueMode; next: boolean; now: number }) {
  const reason = jobReason(job, now);
  const title = (
    <>
      {job.issue !== null && <span className="num">#{job.issue}</span>} {job.title}
    </>
  );
  return (
    <li
      className={cx("lq-job", next && "is-next")}
      data-status={job.status}
      data-testid={next ? "lq-next" : undefined}
    >
      {next && (
        <p className="lq-job__flag">
          {mode === "shadow" ? "Shadow: dispatcher would start this" : "Next up"}
        </p>
      )}
      <p className="lq-job__kind">
        <span className="num">{job.kind}</span>
        {job.status === "dead" && <span className="lq-tag is-bad">Dead-letter</span>}
        {job.status === "leased" && <span className="lq-tag">Starting</span>}
        {job.status === "parked" && <span className="lq-tag">Waiting on you</span>}
      </p>
      <p className="lq-job__title">
        {job.url ? (
          <a href={job.url} target="_blank" rel="noreferrer">
            {title}
          </a>
        ) : (
          title
        )}
      </p>
      <p className="lq-job__meta">
        {job.repo && <span>{shortRepo(job.repo)}</span>}
        <span>
          priority <span className="num">{job.priority}</span>
        </span>
        {job.attempts > 0 && (
          <span>
            attempt <span className="num">{job.attempts}</span>
          </span>
        )}
      </p>
      {reason && <p className="lq-job__reason">{reason}</p>}
    </li>
  );
}

export function QueueBoard({ mode, jobs, now }: { mode: QueueMode; jobs: Job[]; now: number }) {
  if (mode === "off") {
    return (
      <p className="lq-note" data-testid="lq-queue-off">
        The queue isn't switched on yet. Today the approval watcher starts each loop on its own; jobs show
        here once the dispatcher runs.
      </p>
    );
  }
  const cols = columns(jobs, now);
  const next = nextUp(jobs, now);
  const parked = parkedJobs(jobs);
  return (
    <>
      {mode === "shadow" && (
        <p className="lq-shadow" role="note" data-testid="lq-shadow">
          <strong>Shadow mode.</strong> The dispatcher only writes down what it would do; it starts nothing.
          {next ? (
            <>
              {" "}
              It would start: <strong>{next.title}</strong>.
            </>
          ) : (
            " It would start nothing right now."
          )}
        </p>
      )}
      <div className="lq-board">
        {(Object.keys(COLUMN_TITLE) as Column[]).map((col) => (
          <section key={col} className="lq-col" data-col={col} aria-labelledby={`lq-col-${col}`}>
            <h3 id={`lq-col-${col}`} className="lq-col__title">
              {COLUMN_TITLE[col]} <span className="num">{cols[col].length}</span>
            </h3>
            {cols[col].length === 0 ? (
              <p className="lq-note">{COLUMN_EMPTY[col]}</p>
            ) : (
              <ul className="lq-jobs">
                {cols[col].map((job) => (
                  <JobItem key={job.id} job={job} mode={mode} next={next?.id === job.id} now={now} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {parked.length > 0 && (
        <details className="lq-parked" data-testid="lq-parked">
          <summary className="lq-parked__summary">
            Parked <span className="num">{parked.length}</span>
            <span className="lq-parked__why"> · waiting on you, not in line</span>
          </summary>
          <ul className="lq-jobs lq-parked__jobs">
            {parked.map((job) => (
              <JobItem key={job.id} job={job} mode={mode} next={false} now={now} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
