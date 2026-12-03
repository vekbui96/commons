import { ApprovalTag } from "./History";
import {
  ageMs,
  formatAge,
  formatCost,
  lastResultText,
  loopNext,
  stepLabel,
  stepsFor,
  type CurrentRun,
  type Job,
  type Loop,
  type Step,
} from "./view";

const STEP_WORD: Record<Step["state"], string> = {
  done: "done",
  active: "in progress",
  todo: "to do",
  skipped: "skipped",
  failed: "failed",
};

export function StepTracker({ steps }: { steps: Step[] }) {
  return (
    <ol className="lq-steps" aria-label="Run progress" style={{ ["--lq-steps" as string]: steps.length }}>
      {steps.map((step, i) => (
        <li
          key={`${step.name}:${i}`}
          className="lq-step"
          data-state={step.state}
          aria-current={step.state === "active" ? "step" : undefined}
        >
          <span className="lq-step__dot" aria-hidden="true" />
          <span className="lq-step__label">{stepLabel(step.name)}</span>
          <span className="visually-hidden">, {STEP_WORD[step.state]}</span>
        </li>
      ))}
    </ol>
  );
}

function Running({ run, now }: { run: CurrentRun; now: number }) {
  const steps = stepsFor(run);
  const activeIndex = steps.findIndex((s) => s.state === "active" || s.state === "failed");
  const active = activeIndex >= 0 ? steps[activeIndex] : undefined;
  const label = (
    <>
      {run.issue !== null && <span className="num">#{run.issue}</span>} {run.title || "Untitled run"}
    </>
  );
  return (
    <div className="lq-run">
      <p className="lq-run__issue">
        {run.mode && run.mode !== "FULL" && <span className="lq-tag">{run.mode}</span>}
        {run.url ? (
          <a href={run.url} target="_blank" rel="noreferrer">
            {label}
          </a>
        ) : (
          label
        )}{" "}
        <ApprovalTag approval={run.approval} />
      </p>
      <StepTracker steps={steps} />
      <p className="lq-run__status" data-testid="lq-run-status">
        {active ? (
          <>
            Step <span className="num">{activeIndex + 1}</span> of <span className="num">{steps.length}</span>
            : <strong>{stepLabel(active.name)}</strong>
            {active.state === "failed" ? " failed" : ""}
          </>
        ) : (
          <strong>{run.step || "Working"}</strong>
        )}
        {run.startedAt && (
          <>
            {" · "}
            <span className="num">{elapsed(ageMs(run.startedAt, now))}</span> elapsed
          </>
        )}
      </p>
    </div>
  );
}

function elapsed(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

const STATE_WORD: Record<Loop["state"], string> = { running: "Running", idle: "Idle", disabled: "Disabled" };

export function LoopCard({ loop, jobs, now }: { loop: Loop; jobs: Job[]; now: number }) {
  const next = loopNext(loop, jobs, now);
  const p = loop.proposals;
  return (
    <article className="lq-loop" aria-labelledby={`lq-loop-${loop.name}`} data-state={loop.state}>
      <header className="lq-loop__head">
        <h3 id={`lq-loop-${loop.name}`} className="lq-loop__name">
          {loop.name}
        </h3>
        <span className="lq-state" data-state={loop.state}>
          <span className="lq-state__mark" aria-hidden="true" />
          {STATE_WORD[loop.state]}
        </span>
        {loop.repo && <span className="lq-loop__repo num">{loop.repo}</span>}
      </header>

      {loop.needsVe && (
        <p className="lq-needs" role="alert" data-testid="lq-needs-ve">
          <strong>Needs you.</strong> This loop won't start anything until you clear its needs-you flag.
        </p>
      )}

      {loop.state === "running" && loop.current ? (
        <Running run={loop.current} now={now} />
      ) : (
        <p className="lq-loop__idle">
          {loop.state === "disabled"
            ? "Turned off. Its scheduled task is disabled."
            : loop.state === "running"
              ? "Running; the hub hasn't reported which step yet."
              : "Idle."}
          {loop.lastRun && (
            <>
              {" "}
              Last run {lastResultText(loop.lastRun.result)}
              {loop.lastRun.endedAt ? ` ${formatAge(ageMs(loop.lastRun.endedAt, now))}` : ""}
              {loop.lastRun.costUsd !== null && (
                <>
                  , <span className="num">{formatCost(loop.lastRun.costUsd)}</span>
                </>
              )}
              .
            </>
          )}
        </p>
      )}

      <dl className="lq-facts">
        {next && (
          <div>
            <dt>Up next</dt>
            <dd>{next}</dd>
          </div>
        )}
        {p && (
          <div>
            <dt>Proposals</dt>
            <dd>
              <span className="num">
                {p.awaitingReview}/{p.cap}
              </span>{" "}
              awaiting review · <span className="num">{p.approvedBuildable}</span> approved
              {p.failed > 0 && (
                <>
                  {" "}
                  · <span className="num">{p.failed}</span> failed
                </>
              )}
            </dd>
          </div>
        )}
      </dl>

      {loop.alerts.length > 0 && (
        <ul className="lq-alerts" aria-label={`Alerts for ${loop.name}`}>
          {loop.alerts.map((a, i) => (
            <li key={i} className="lq-alert" data-level={a.level}>
              <span className="lq-alert__mark" aria-hidden="true">
                {a.level === "bad" ? "!" : "·"}
              </span>
              <span className="visually-hidden">{a.level === "bad" ? "Problem: " : "Warning: "}</span>
              {a.url ? (
                <a href={a.url} target="_blank" rel="noreferrer">
                  {a.text}
                </a>
              ) : (
                a.text
              )}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
