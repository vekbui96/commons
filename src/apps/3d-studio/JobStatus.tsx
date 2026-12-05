import { Button } from "@/ui";
import { PIPELINE, STEP_LABEL, errorText, isWorking, stateLabel, waitText } from "./model";
import type { ProjectState, StepInfo, StepKind } from "./types";

export interface JobStatusProps {
  state: ProjectState;
  step: StepInfo | null;
  error?: string | null;
  /** Which step failed, for the heading (when known). */
  failedStep?: StepKind | null;
  onRetry?: () => void;
  onCancel?: () => void;
  /** A retry or cancel is being sent. */
  sending?: boolean;
  /** The steps to tick off (a refine skips reading the picture). */
  steps?: StepKind[];
}

/**
 * Where a project's job is: waiting (and why), running with the AI steps ticked
 * off, or failed with the error and a retry.
 */
export function JobStatus({
  state,
  step,
  error = null,
  failedStep = null,
  onRetry,
  onCancel,
  sending = false,
  steps = PIPELINE,
}: JobStatusProps) {
  if (state === "failed") {
    return (
      <section className="s3d-status" data-tone="bad" role="alert" aria-label="Failed">
        <p className="s3d-status__title">
          <span aria-hidden="true">✕</span>
          {error === "cancelled" ? "Stopped" : failedStep ? `${STEP_LABEL[failedStep]} failed` : "It failed"}
        </p>
        <p className="s3d-status__detail">{errorText(error)}</p>
        {onRetry && (
          <Button onClick={onRetry} disabled={sending}>
            {sending ? "Retrying…" : "Retry"}
          </Button>
        )}
      </section>
    );
  }
  if (!isWorking(state)) return null;

  const kind =
    step?.kind ??
    (state === "reading"
      ? "spec"
      : state === "modelling"
        ? "cad"
        : state === "rendering"
          ? "render"
          : "review");
  const active = steps.indexOf(kind);
  const waiting = step ? !step.startedAt : false;
  const wait = waitText(step?.waitReason);
  return (
    <section className="s3d-status" data-tone="busy" aria-label="Progress">
      <p className="s3d-status__title" role="status">
        <span className="s3d-spinner" aria-hidden="true" /> {stateLabel({ state, step })}
        {step && step.round > 0 && <span className="s3d-muted"> (of 2 automatic)</span>}
      </p>
      {wait && <p className="s3d-status__detail">{wait}</p>}
      {active >= 0 && (
        <ol className="s3d-steps">
          {steps.map((s, i) => {
            const at = i < active ? "done" : i === active ? (waiting ? "next" : "now") : "todo";
            return (
              <li key={s} data-at={at} aria-current={i === active ? "step" : undefined}>
                <span className="s3d-steps__mark" aria-hidden="true">
                  {at === "done" ? "✓" : at === "now" ? "●" : "○"}
                </span>
                {STEP_LABEL[s]}
                <span className="visually-hidden">
                  {at === "done" ? " (done)" : at === "now" ? " (now)" : at === "next" ? " (waiting)" : ""}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {onCancel && state !== "rendering" && (
        <Button variant="secondary" onClick={onCancel} disabled={sending}>
          Stop
        </Button>
      )}
    </section>
  );
}
