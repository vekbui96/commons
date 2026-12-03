import { useCallback, useEffect, useId, useRef, useState } from "react";
import { API_BASE, getLoopsActionStatus, postLoopsAction } from "@/api/client";
import { Button } from "@/ui";
import {
  ACTION_POLL_MS,
  ACTION_TEXT_MAX,
  ACTION_WAIT_MS,
  ageMs,
  autoApproveText,
  blockingText,
  blocksSomething,
  confirmText,
  describeActionError,
  formatAge,
  formatWhen,
  isDestructive,
  KIND_LABEL,
  primaryOption,
  retryAt,
  shortRepo,
  TEXT_ACTIONS,
  type InboxItem,
  type InboxOption,
} from "./view";

/**
 * Where one item's answer stands. `write` and `confirm` happen on the card;
 * `sending` is the POST; `pending` polls the request every 2 s for up to 60 s.
 */
export type Phase =
  | { k: "idle" }
  | { k: "write"; option: InboxOption }
  | { k: "confirm"; option: InboxOption }
  | { k: "sending"; option: InboxOption }
  | { k: "pending"; option: InboxOption; requestId: string }
  | { k: "applied"; option: InboxOption }
  | { k: "rejected"; option: InboxOption; detail: string }
  | { k: "timeout"; option: InboxOption; requestId: string }
  | { k: "error"; option: InboxOption; message: string };

const BUSY: ReadonlySet<Phase["k"]> = new Set(["sending", "pending", "timeout", "applied"]);

const TONE: Record<InboxItem["kind"], "bad" | "warn" | "muted"> = {
  failed: "bad",
  "deploy-uncertain": "bad",
  input: "warn",
  review: "muted",
};

const APPLIED_TEXT: Partial<Record<InboxOption["action"], string>> = {
  hold: "held. It won't build unless you approve it.",
  close: "closed on GitHub.",
};

function waitedFor(since: string | null, now: number): string {
  if (!since) return "";
  const age = formatAge(ageMs(since, now));
  return age === "just now" ? "since just now" : `for ${age.replace(" ago", "")}`;
}

function StatusLine({ phase }: { phase: Phase }) {
  switch (phase.k) {
    case "sending":
    case "pending":
      return <>Sent… waiting for the hub to apply it.</>;
    case "applied":
      return (
        <>
          <strong>Done:</strong> {APPLIED_TEXT[phase.option.action] ?? "back in the queue."}
        </>
      );
    case "rejected":
      return (
        <>
          <strong>Rejected:</strong> {phase.detail || "the hub didn't apply it."}
        </>
      );
    case "timeout":
      return (
        <>
          <strong>Still pending,</strong> check later. The hub hasn't picked it up within a minute.
        </>
      );
    case "error":
      return <>{phase.message}</>;
    default:
      return null;
  }
}

export function InboxCard({
  item,
  now,
  phase,
  gone = false,
  coolingDown = false,
  onPhase,
  onSend,
}: {
  item: InboxItem;
  now: number;
  phase: Phase;
  /** No longer in the hub's inbox (handled); kept to show how it ended. */
  gone?: boolean;
  /** The API's hourly limit was hit: options wait until Retry-After passes. */
  coolingDown?: boolean;
  onPhase: (phase: Phase) => void;
  onSend: (option: InboxOption, text?: string) => void;
}) {
  const [text, setText] = useState("");
  const textId = useId();
  const busy = BUSY.has(phase.k) || gone || coolingDown;
  const primary = primaryOption(item.options);
  const label = (
    <>
      {item.issue !== null && <span className="num">#{item.issue}</span>} {item.title}
    </>
  );
  const countdown = gone ? null : autoApproveText(item.autoApproveAt, now);
  const status = phase.k === "idle" || phase.k === "write" || phase.k === "confirm" ? null : phase;

  return (
    <article
      className="lq-ask"
      data-kind={item.kind}
      data-blocking={blocksSomething(item) || undefined}
      data-phase={phase.k}
      aria-labelledby={`lq-ask-${item.id}`}
      aria-busy={phase.k === "sending" || phase.k === "pending" || undefined}
      data-testid="lq-ask"
    >
      <header className="lq-ask__head">
        <span className="lq-budget" data-tone={TONE[item.kind]}>
          {KIND_LABEL[item.kind]}
        </span>
        <span className="lq-ask__where">
          {item.loop && <span className="lq-ask__loop">{item.loop}</span>}
          {item.repo && shortRepo(item.repo) !== item.loop && (
            <>
              {item.loop && " · "}
              {shortRepo(item.repo)}
            </>
          )}
        </span>
        {item.since && (
          <time className="lq-ask__since" dateTime={item.since} title={new Date(item.since).toLocaleString()}>
            waiting {waitedFor(item.since, now)}
          </time>
        )}
      </header>

      <h3 id={`lq-ask-${item.id}`} className="lq-ask__title">
        {item.url ? (
          <a href={item.url} target="_blank" rel="noreferrer">
            {label}
          </a>
        ) : (
          label
        )}
      </h3>

      {item.question && <p className="lq-ask__question">{item.question}</p>}

      {countdown && item.autoApproveAt && (
        <p className="lq-ask__auto" data-testid="lq-ask-auto">
          {countdown} (
          <time dateTime={item.autoApproveAt} title={new Date(item.autoApproveAt).toLocaleString()}>
            {formatWhen(item.autoApproveAt, now)}
          </time>
          ).
        </p>
      )}

      <p className="lq-ask__blocks" data-blocking={blocksSomething(item) || undefined}>
        {blockingText(item)}
      </p>

      {status && (
        <p className="lq-ask__status" role="status" data-phase={status.k} data-testid="lq-ask-status">
          <StatusLine phase={status} />
        </p>
      )}

      {!gone && phase.k === "write" && (
        <form
          className="lq-ask__write"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) onSend(phase.option, text.trim());
          }}
        >
          <label className="lq-ask__label" htmlFor={textId}>
            {phase.option.label}
          </label>
          <textarea
            id={textId}
            className="ui-input lq-ask__text"
            rows={3}
            maxLength={ACTION_TEXT_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoFocus
            aria-describedby={`${textId}-count`}
          />
          <p className="lq-ask__count" id={`${textId}-count`}>
            <span className="num">{text.length}</span>/<span className="num">{ACTION_TEXT_MAX}</span> · posted
            on the issue as you
          </p>
          <div className="lq-ask__actions">
            <Button type="submit" disabled={text.trim() === "" || coolingDown}>
              Send
            </Button>
            <Button variant="secondary" onClick={() => onPhase({ k: "idle" })}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {!gone && phase.k === "confirm" && (
        <div className="lq-ask__confirm" role="group" aria-label="Confirm">
          <p>{confirmText(item, phase.option)}</p>
          <div className="lq-ask__actions">
            <Button variant="danger" onClick={() => onSend(phase.option)} disabled={coolingDown} autoFocus>
              {phase.option.label}
            </Button>
            <Button variant="secondary" onClick={() => onPhase({ k: "idle" })}>
              Keep it
            </Button>
          </div>
        </div>
      )}

      {phase.k === "timeout" && (
        <div className="lq-ask__actions">
          <Button
            variant="secondary"
            onClick={() => onPhase({ k: "pending", option: phase.option, requestId: phase.requestId })}
          >
            Check again
          </Button>
        </div>
      )}

      {!gone &&
        phase.k !== "write" &&
        phase.k !== "confirm" &&
        phase.k !== "timeout" &&
        phase.k !== "applied" && (
          <div className="lq-ask__actions">
            {item.options.length === 0 ? (
              <p className="lq-note">No options from the hub; answer on GitHub.</p>
            ) : (
              item.options.map((option) => (
                <Button
                  key={option.action}
                  variant={option === primary ? "primary" : "secondary"}
                  className={isDestructive(option.action) ? "lq-ask__destructive" : undefined}
                  disabled={busy}
                  onClick={() => {
                    if (option.needsText) {
                      setText("");
                      onPhase({ k: "write", option });
                    } else if (isDestructive(option.action)) onPhase({ k: "confirm", option });
                    else onSend(option);
                  }}
                >
                  {option.label}
                </Button>
              ))
            )}
          </div>
        )}
    </article>
  );
}

const IDLE: Phase = { k: "idle" };

/**
 * The "Waiting on you" section. Owns each item's phase, so an item the hub has
 * already removed still shows how its answer ended (and a pending one keeps
 * polling) until the page is reloaded.
 */
export function Inbox({
  items,
  now,
  onApplied = () => {},
  base = API_BASE,
}: {
  items: InboxItem[];
  now: number;
  /** Called when the hub applied an answer (the page refreshes the view). */
  onApplied?: () => void;
  base?: string | null;
}) {
  const [phases, setPhases] = useState<Record<string, Phase>>({});
  const [known, setKnown] = useState<Record<string, InboxItem>>({});
  const [blockedUntil, setBlockedUntil] = useState(0);
  const live = useRef(true);
  const polls = useRef(new Set<string>());

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const setPhase = useCallback((id: string, phase: Phase) => {
    if (live.current) setPhases((all) => ({ ...all, [id]: phase }));
  }, []);

  const poll = useCallback(
    async (id: string, option: InboxOption, requestId: string) => {
      if (polls.current.has(requestId)) return;
      polls.current.add(requestId);
      const deadline = Date.now() + ACTION_WAIT_MS;
      try {
        while (live.current && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, ACTION_POLL_MS));
          if (!live.current) return;
          try {
            const result = await getLoopsActionStatus(requestId, base);
            if (result.status === "applied") {
              setPhase(id, { k: "applied", option });
              onApplied();
              return;
            }
            if (result.status === "rejected") {
              setPhase(id, { k: "rejected", option, detail: result.detail });
              return;
            }
          } catch {
            // A missed poll is not an answer; try again until the deadline.
          }
        }
        setPhase(id, { k: "timeout", option, requestId });
      } finally {
        polls.current.delete(requestId);
      }
    },
    [base, onApplied, setPhase],
  );

  // A "Check again" puts a timed-out request back to pending: start polling it.
  useEffect(() => {
    for (const [id, phase] of Object.entries(phases)) {
      if (phase.k === "pending" && !polls.current.has(phase.requestId))
        void poll(id, phase.option, phase.requestId);
    }
  }, [phases, poll]);

  const send = (item: InboxItem, option: InboxOption, text?: string) => {
    setKnown((all) => ({ ...all, [item.id]: item }));
    setPhase(item.id, { k: "sending", option });
    postLoopsAction(
      {
        inboxId: item.id,
        action: option.action,
        ...(text !== undefined && TEXT_ACTIONS.includes(option.action) ? { text } : {}),
      },
      base,
    ).then(
      ({ requestId }) => setPhase(item.id, { k: "pending", option, requestId }),
      (err: unknown) => {
        const until = retryAt(err, Date.now());
        if (until !== null && live.current) setBlockedUntil(until);
        setPhase(item.id, { k: "error", option, message: describeActionError(err) });
      },
    );
  };

  const current = new Set(items.map((i) => i.id));
  const handled = Object.values(known).filter(
    (item) => !current.has(item.id) && (phases[item.id] ?? IDLE).k !== "idle",
  );

  return (
    <section className="lq-section" aria-labelledby="lq-inbox" data-testid="lq-inbox">
      <h2 id="lq-inbox" className="lq-section__title">
        Waiting on you
        <span className="lq-count num" data-zero={items.length === 0 || undefined}>
          {items.length}
        </span>
      </h2>
      {items.length === 0 && (
        <p className="lq-note" data-testid="lq-inbox-empty">
          Nothing waiting on you.
        </p>
      )}
      {items.length + handled.length > 0 && (
        <ul className="lq-asks">
          {items.map((item) => (
            <li key={item.id}>
              <InboxCard
                item={item}
                now={now}
                phase={phases[item.id] ?? IDLE}
                coolingDown={now < blockedUntil && Date.now() < blockedUntil}
                onPhase={(p) => setPhase(item.id, p)}
                onSend={(option, text) => send(item, option, text)}
              />
            </li>
          ))}
          {handled.map((item) => (
            <li key={item.id}>
              <InboxCard
                item={item}
                now={now}
                phase={phases[item.id] ?? IDLE}
                gone
                onPhase={(p) => setPhase(item.id, p)}
                onSend={() => {}}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
