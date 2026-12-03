import { useState } from "react";
import { Button } from "@/ui";
import {
  ageMs,
  formatAge,
  formatClock,
  formatCost,
  formatDuration,
  formatModel,
  shortRepo,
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
};

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  const o = OUTCOME[outcome];
  return (
    <span className="lq-outcome" data-tone={o.tone}>
      <span aria-hidden="true">{o.mark}</span> {o.word}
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
                <OutcomeBadge outcome={r.outcome} />
              </td>
              <td data-label="Issue" className="lq-runs__title">
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noreferrer">
                    {title}
                  </a>
                ) : (
                  title
                )}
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
