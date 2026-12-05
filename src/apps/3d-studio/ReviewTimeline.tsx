import { ORIGIN_LABEL } from "./model";
import type { ReviewStatus, Version } from "./types";

export interface ReviewTimelineProps {
  /** The project's versions (full), any order; hand-written ones are left out. */
  versions: Pick<Version, "id" | "n" | "origin" | "round" | "note" | "review">[];
  maxFixes?: number;
}

const VERDICT: Record<ReviewStatus, { mark: string; text: string; tone: string }> = {
  pending: { mark: "…", text: "Being checked", tone: "busy" },
  pass: { mark: "✓", text: "Looks right", tone: "ok" },
  fix: { mark: "↻", text: "Needs fixes", tone: "warn" },
  skipped: { mark: "–", text: "Not checked", tone: "muted" },
  failed: { mark: "!", text: "The check failed", tone: "bad" },
};

/** Gemini's checks of each version's previews and the auto-fix rounds, oldest first. */
export function ReviewTimeline({ versions, maxFixes = 2 }: ReviewTimelineProps) {
  const rows = versions.filter((v) => v.origin !== "manual").sort((a, b) => a.n - b.n);
  if (rows.length === 0) return <p className="s3d-muted">No checks yet.</p>;
  const latest = rows.at(-1);
  const fixesUsed = latest?.round ?? 0;
  return (
    <div className="s3d-review">
      <p className="s3d-muted">
        <span className="num">{fixesUsed}</span> of <span className="num">{maxFixes}</span> automatic fix
        rounds used on the latest model.
      </p>
      <ol className="s3d-timeline">
        {rows.map((v) => {
          const verdict = v.review ? VERDICT[v.review.status] : null;
          return (
            <li key={v.id} className="s3d-timeline__item">
              <span className="s3d-timeline__mark" data-tone={verdict?.tone ?? "muted"} aria-hidden="true">
                {verdict?.mark ?? "·"}
              </span>
              <div className="s3d-timeline__body">
                <p className="s3d-timeline__head">
                  <span className="num">v{v.n}</span> {ORIGIN_LABEL[v.origin]}
                  {v.origin === "fix" && <span className="s3d-muted"> (round {v.round})</span>}
                  {verdict && (
                    <>
                      {" · "}
                      <strong>{verdict.text}</strong>
                    </>
                  )}
                </p>
                {v.origin === "refine" && v.note && <p className="s3d-timeline__quote">“{v.note}”</p>}
                {v.review?.notes && <p className="s3d-timeline__notes">{v.review.notes}</p>}
                {v.review && v.review.fixes.length > 0 && (
                  <ul className="s3d-timeline__fixes">
                    {v.review.fixes.map((f, i) => (
                      <li key={i}>
                        {f.issue}
                        {f.fix && <span className="s3d-muted"> → {f.fix}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
