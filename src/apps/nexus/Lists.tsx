import { useCallback, useState, type ReactNode } from "react";
import { Button } from "@/ui";
import type { NexusApi } from "./api";
import { Badge, ErrorLine, Loaded, SectionHead } from "./bits";
import { ago, canCancel, stamp, TASK_LABEL, taskTone } from "./model";
import { useLoad } from "./useLoad";

/** A row with one action button (delete, cancel); its error shows under it. */
function Row({
  label,
  children,
  action,
}: {
  label: string;
  children: ReactNode;
  action?: { label: string; run: () => Promise<unknown> };
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = async () => {
    if (!action) return;
    setBusy(true);
    setError(null);
    try {
      await action.run();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <li className="nx-row" aria-label={label}>
      <div className="nx-row__main">{children}</div>
      {action && (
        <Button
          variant="secondary"
          onClick={() => void run()}
          disabled={busy}
          aria-label={`${action.label}: ${label}`}
        >
          {action.label}
        </Button>
      )}
      <ErrorLine error={error} />
    </li>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="nx-muted">{children}</p>;
const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const Meta = ({ children }: { children: ReactNode }) => <p className="nx-row__meta">{children}</p>;
const When = ({ at, now }: { at: string | number; now: number }) => (
  <span title={stamp(at)}>{ago(at, now)}</span>
);

export function Notes({ api, now }: { api: NexusApi; now: number }) {
  const fetcher = useCallback(() => api.notes(), [api]);
  const { load, reload } = useLoad(fetcher);
  return (
    <section className="nx-section" aria-labelledby="nx-notes">
      <SectionHead id="nx-notes" title="Notes" onRefresh={reload} />
      <Loaded load={load} what="notes" retry={reload}>
        {({ notes }) =>
          notes.length === 0 ? (
            <Empty>No notes yet. Notes taken on the device show up here.</Empty>
          ) : (
            <ul className="nx-rows" aria-label="Notes">
              {notes.map((n) => (
                <Row
                  key={n.id}
                  label={short(n.text)}
                  action={{ label: "Delete", run: () => api.deleteNote(n.id).then(reload) }}
                >
                  <p className="nx-row__text">{n.text}</p>
                  <Meta>
                    <When at={n.at} now={now} />
                    {n.device && <> · {n.device}</>}
                    {n.tags.length > 0 && <> · {n.tags.map((t) => `#${t}`).join(" ")}</>}
                  </Meta>
                </Row>
              ))}
            </ul>
          )
        }
      </Loaded>
    </section>
  );
}

export function Tasks({ api, now }: { api: NexusApi; now: number }) {
  const fetcher = useCallback(() => api.tasks(), [api]);
  const { load, reload } = useLoad(fetcher);
  return (
    <section className="nx-section" aria-labelledby="nx-tasks">
      <SectionHead id="nx-tasks" title="Tasks" onRefresh={reload} />
      <Loaded load={load} what="tasks" retry={reload}>
        {({ tasks }) =>
          tasks.length === 0 ? (
            <Empty>No tasks yet. Questions asked on the device show up here.</Empty>
          ) : (
            <ul className="nx-rows" aria-label="Tasks">
              {tasks.map((t) => (
                <Row
                  key={t.id}
                  label={short(t.text)}
                  action={
                    canCancel(t.status)
                      ? { label: "Cancel", run: () => api.cancelTask(t.id).then(reload) }
                      : undefined
                  }
                >
                  <p className="nx-row__title">
                    <Badge tone={taskTone(t.status)}>{TASK_LABEL[t.status]}</Badge> {t.text}
                  </p>
                  {t.answer && <p className="nx-row__text">{t.answer}</p>}
                  <Meta>
                    {t.kind} · <When at={t.createdAt} now={now} />
                    {t.detail && <> · {t.detail}</>}
                  </Meta>
                </Row>
              ))}
            </ul>
          )
        }
      </Loaded>
    </section>
  );
}

export function Memory({ api, now }: { api: NexusApi; now: number }) {
  const fetcher = useCallback(() => api.facts(), [api]);
  const { load, reload } = useLoad(fetcher);
  return (
    <section className="nx-section" aria-labelledby="nx-memory">
      <SectionHead id="nx-memory" title="Memory" onRefresh={reload} />
      <p className="nx-muted">Facts the companion has learned. Delete one and it forgets it.</p>
      <Loaded load={load} what="memory" retry={reload}>
        {({ facts }) =>
          facts.length === 0 ? (
            <Empty>Nothing remembered yet.</Empty>
          ) : (
            <ul className="nx-rows" aria-label="Facts">
              {facts.map((f) => (
                <Row
                  key={f.id}
                  label={short(f.text)}
                  action={{ label: "Forget", run: () => api.deleteFact(f.id).then(reload) }}
                >
                  <p className="nx-row__text">{f.text}</p>
                  <Meta>
                    <When at={f.at} now={now} />
                    {f.device && <> · {f.device}</>}
                  </Meta>
                </Row>
              ))}
            </ul>
          )
        }
      </Loaded>
    </section>
  );
}

export function History({ api, now }: { api: NexusApi; now: number }) {
  const fetcher = useCallback(() => api.history(), [api]);
  const { load, reload } = useLoad(fetcher);
  return (
    <section className="nx-section" aria-labelledby="nx-history">
      <SectionHead id="nx-history" title="Conversation history" onRefresh={reload} />
      <Loaded load={load} what="history" retry={reload}>
        {({ turns }) =>
          turns.length === 0 ? (
            <Empty>No conversations yet.</Empty>
          ) : (
            <ul className="nx-rows" aria-label="Conversation turns">
              {turns.map((t) => (
                <Row key={t.turn} label={short(t.user)}>
                  <p className="nx-row__text">
                    <span className="nx-who">You</span> {t.user}
                  </p>
                  <p className="nx-row__text">
                    <span className="nx-who">Nexus</span> {t.assistant}
                  </p>
                  <Meta>
                    <When at={t.at} now={now} /> · {t.device}
                    {t.emotion && <> · {t.emotion}</>}
                  </Meta>
                </Row>
              ))}
            </ul>
          )
        }
      </Loaded>
    </section>
  );
}

export function Logs({ api, now }: { api: NexusApi; now: number }) {
  const fetcher = useCallback(() => api.logs(), [api]);
  const { load, reload } = useLoad(fetcher);
  return (
    <section className="nx-section" aria-labelledby="nx-logs">
      <SectionHead id="nx-logs" title="Device logs" onRefresh={reload} />
      <p className="nx-muted">Warnings and errors the devices reported, kept 14 days.</p>
      <Loaded load={load} what="logs" retry={reload}>
        {({ entries }) =>
          entries.length === 0 ? (
            <Empty>No warnings or errors reported.</Empty>
          ) : (
            <ul className="nx-rows" aria-label="Log entries">
              {entries.map((e, i) => (
                <Row key={`${String(e.at)}-${i}`} label={short(e.msg)}>
                  <p className="nx-row__title">
                    <Badge tone={e.level === "error" ? "danger" : "warn"}>
                      {e.level === "error" ? "Error" : "Warning"}
                    </Badge>{" "}
                    <span className="num">{e.msg}</span>
                  </p>
                  <Meta>
                    <When at={e.at} now={now} /> · {e.device}
                    {e.ctx && Object.keys(e.ctx).length > 0 && (
                      <>
                        {" "}
                        · <span className="num">{JSON.stringify(e.ctx)}</span>
                      </>
                    )}
                  </Meta>
                </Row>
              ))}
            </ul>
          )
        }
      </Loaded>
    </section>
  );
}
