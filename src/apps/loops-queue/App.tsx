import { API_BASE } from "@/api/client";
import { Button, NeedsApi } from "@/ui";
import { EventFeed, RecentRuns } from "./History";
import { Inbox } from "./Inbox";
import { LoopCard } from "./Now";
import { QueueBoard } from "./Queue";
import { useNow, useWorkView } from "./useWorkView";
import {
  ageMs,
  describeError,
  formatAge,
  isBusy,
  isStale,
  pollInterval,
  MISSING_TEXT,
  type Verdict,
  type WorkView,
} from "./view";
import "./loops-queue.css";

const BUDGET: Record<Verdict, { word: string; tone: "ok" | "warn" | "bad" | "muted"; help: string }> = {
  normal: { word: "Budget normal", tone: "ok", help: "Loops run as planned." },
  "no-opus": { word: "Budget: no Opus", tone: "warn", help: "Heavy models are off until usage drops." },
  hold: { word: "Budget: hold", tone: "bad", help: "Automated Claude work is paused." },
  unknown: { word: "Budget unknown", tone: "muted", help: "The hub didn't report the plan budget." },
};

const QUEUE_MODE: Record<WorkView["queue"]["mode"], string> = {
  off: "Off",
  shadow: "Shadow",
  live: "Live",
};

export function WorkViewScreen({
  view,
  failed = false,
  loading = false,
  onRefresh = () => {},
}: {
  view: WorkView;
  failed?: boolean;
  loading?: boolean;
  onRefresh?: () => void;
}) {
  const now = useNow(isBusy(view) ? 5_000 : 30_000);
  const age = ageMs(view.generatedAt, now);
  const budget = BUDGET[view.budget.verdict];
  const pollSec = pollInterval(view) / 1000;
  return (
    <div className="lq">
      <div className="lq-head">
        <p className="lq-head__when">
          Updated{" "}
          <time dateTime={view.generatedAt} title={new Date(view.generatedAt).toLocaleString()}>
            {formatAge(age)}
          </time>
          <span className="lq-head__poll">
            {" "}
            · checks every <span className="num">{pollSec}</span> s
          </span>
        </p>
        <span className="lq-budget" data-tone={budget.tone} title={budget.help} data-testid="lq-budget">
          {budget.word}
          {view.budget.detail && <span className="lq-budget__detail"> · {view.budget.detail}</span>}
        </span>
        <Button variant="secondary" onClick={onRefresh} disabled={loading} className="lq-head__refresh">
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
      {isStale(view, now) && (
        <p className="lq-banner" role="status" data-testid="lq-stale">
          <strong>Out of date.</strong> This view is {formatAge(age).replace(" ago", "")} old, so the hub may
          have stopped writing it. What you see below may no longer be true.
        </p>
      )}
      {failed && (
        <p className="lq-note" role="status" data-testid="lq-failed">
          The last refresh failed; showing the view from {formatAge(age)}.
        </p>
      )}

      <Inbox items={view.inbox} now={now} onApplied={onRefresh} />

      <section className="lq-section" aria-labelledby="lq-now">
        <h2 id="lq-now" className="lq-section__title">
          Now
        </h2>
        {view.loops.length === 0 ? (
          <p className="lq-note">No loops reported.</p>
        ) : (
          <div className="lq-loops">
            {view.loops.map((loop) => (
              <LoopCard key={loop.name} loop={loop} jobs={view.queue.jobs} now={now} />
            ))}
          </div>
        )}
      </section>

      <section className="lq-section" aria-labelledby="lq-queue">
        <h2 id="lq-queue" className="lq-section__title">
          Queue{" "}
          <span className="lq-tag" data-mode={view.queue.mode} data-testid="lq-mode">
            {QUEUE_MODE[view.queue.mode]}
          </span>
        </h2>
        <QueueBoard mode={view.queue.mode} jobs={view.queue.jobs} now={now} />
      </section>

      <section className="lq-section" aria-labelledby="lq-recent">
        <h2 id="lq-recent" className="lq-section__title">
          Recent runs
        </h2>
        <RecentRuns runs={view.recent} now={now} />
      </section>

      <section className="lq-section" aria-labelledby="lq-events">
        <h2 id="lq-events" className="lq-section__title">
          Events
        </h2>
        <EventFeed events={view.events} />
      </section>

      <p className="lq-note">
        From the ops hub. Answers in "Waiting on you" go to the hub, which applies them on GitHub as you;
        everything else here is read only.
      </p>
    </div>
  );
}

function Loader() {
  const { view, missing, error, loading, refresh } = useWorkView();
  if (missing) {
    return (
      <div className="lq-empty" role="status" data-testid="lq-missing">
        <p>{MISSING_TEXT}</p>
        <Button variant="secondary" onClick={refresh} disabled={loading}>
          Check now
        </Button>
      </div>
    );
  }
  if (view)
    return <WorkViewScreen view={view} failed={error !== null} loading={loading} onRefresh={refresh} />;
  if (error !== null) {
    return (
      <div className="lq-empty" role="status" data-testid="lq-error">
        <p>{describeError(error)}</p>
        <Button variant="secondary" onClick={refresh} disabled={loading}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <p className="loading" role="status">
      Loading loops and queue…
    </p>
  );
}

export default function LoopsQueueApp() {
  return (
    <NeedsApi base={API_BASE}>
      <Loader />
    </NeedsApi>
  );
}
