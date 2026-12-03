import { useState } from "react";
import { Button } from "@/ui";
import {
  ageMs,
  APPROVAL_LABEL,
  formatAge,
  formatClock,
  formatCost,
  formatDuration,
  formatModel,
  shortRepo,
  type Approval,
  type FeedEvent,
  type Outcome,
  type RecentRun,
} from "./view";

const OUTCOME: Record<Outcome, { word: string; mark: string; tone: "ok" | "bad" | "warn" | "muted" }> = {
  deployed: { word: "Deployed", mark: "✓", tone: "ok" },
  failed: { word: "Failed", mark: "×", tone: "bad" },
  "rolled-back": { word: "Rolled back", mark: "↶", tone: "warn" },
  skipped: { word: "Skipped", mark: "–", tone: "muted" },
  proposed: { word: "Proposed", mark: "+", tone: "muted" },
  killed: { word: "Killed", mark: "×", tone: "bad" },
  other: { word: "Ended", mark: "·", tone: "muted" },
};

/** Free-text outcomes ("killed at step ci") show as sent, with a capital first letter. */
export function OutcomeBadge({ outcome, text = "" }: { outcome: Outcome; text?: string }) {
  const o = OUTCOME[outcome];
  const word =
    (outcome === "killed" || outcome === "other") && text
      ? text.charAt(0).toUpperCase() + text.slice(1)
      : o.word;
  return (
    <span className="lq-outcome" data-tone={o.tone} data-outcome={outcome}>
      <span aria-hidden="true">{o.mark}</span> {word}
    </span>
  );
}

/** Who approved it. `auto` reads "auto (no objection)", never as Ve's approval. */
export function ApprovalTag({ approval }: { approval: Approval | null }) {
  if (!approval) return null;
  const a = APPROVAL_LABEL[approval];
  return (
    <span className="lq-tag lq-approval" data-approval={approval} title={a.title} data-testid="lq-approval">
      <span className="visually-hidden">Approval: </span>
      {a.word}
    </span>
  );
}

export function RecentRuns({ runs, now }: { runs: RecentRun[]; now: number }) {
  if (runs.length === 0) return <p className="lq-note">No runs recorded yet.</p>;
  return (
    <table className="lq-runs">
      <thead>
        <tr>
          <th scope="col">Outcome</th>
          <th scope="col">Issue</th>
          <th scope="col">Loop</th>
          <th scope="col">Ended</th>
          <th scope="col" className="is-num">
            Took
          </th>
          <th scope="col" className="is-num">
            Cost
          </th>
          <th scope="col">Model</th>
        </tr>
      </thead>
      <tbody>
        {runs.slice(0, 30).map((r, i) => {
          const title = (
            <>
              {r.issue !== null && <span className="num">#{r.issue}</span>} {r.title}
            </>
          );
          return (
            <tr key={`${r.runId}:${r.issue ?? i}`}>
              <td data-label="Outcome">
                <OutcomeBadge outcome={r.outcome} text={r.outcomeText} />
              </td>
              <td data-label="Issue" className="lq-runs__title">
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noreferrer">
                    {title}
                  </a>
                ) : (
                  title
                )}{" "}
                <ApprovalTag approval={r.approval} />
              </td>
              <td data-label="Loop">{r.loop}</td>
              <td data-label="Ended">
                {r.endedAt ? (
                  <time dateTime={r.endedAt} title={new Date(r.endedAt).toLocaleString()}>
                    {formatAge(ageMs(r.endedAt, now))}
                  </time>
                ) : (
                  "–"
                )}
              </td>
              <td data-label="Took" className="is-num num">
                {formatDuration(r.durationSec)}
              </td>
              <td data-label="Cost" className="is-num num">
                {formatCost(r.costUsd)}
              </td>
              <td data-label="Model">{formatModel(r.model)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const FEED_PREVIEW = 12;

export function EventFeed({ events }: { events: FeedEvent[] }) {
  const [all, setAll] = useState(false);
  if (events.length === 0) return <p className="lq-note">No events yet.</p>;
  const sorted = [...events].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)).slice(0, 50);
  const shown = all ? sorted : sorted.slice(0, FEED_PREVIEW);
  return (
    <>
      <ol className="lq-feed">
        {shown.map((e, i) => (
          <li key={`${e.ts}:${i}`} className="lq-feed__item">
            <time className="num lq-feed__time" dateTime={e.ts} title={new Date(e.ts).toLocaleString()}>
              {formatClock(e.ts)}
            </time>
            <span className="lq-feed__what">
              {[e.source, e.type].filter(Boolean).join(" · ")}
              {e.repo && (
                <span className="lq-feed__repo">
                  {" "}
                  {shortRepo(e.repo)}
                  {e.issue !== null && <span className="num">#{e.issue}</span>}
                </span>
              )}
            </span>
            <span className="lq-feed__detail">{e.detail}</span>
          </li>
        ))}
      </ol>
      {sorted.length > FEED_PREVIEW && (
        <Button variant="secondary" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? "Show fewer" : `Show all ${sorted.length}`}
        </Button>
      )}
    </>
  );
}
