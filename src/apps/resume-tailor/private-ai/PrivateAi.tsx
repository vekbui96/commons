/**
 * The resume tailor's private AI rewrite screens (private build only; the
 * public build never includes this folder). Wraps the public keyword steps
 * ("Tailor") and adds Jobs, Questions and My context.
 */
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { API_BASE } from "@/api/client";
import { NeedsApi, Toast, useToast } from "@/ui";
import { AiPrivacySection } from "./AiPrivacy";
import { ApiContext, makeApi } from "./api";
import { ContextView } from "./ContextView";
import { JobsView } from "./JobsView";
import { openQuestionCount, PHASE_LABELS, waitText } from "./labels";
import { QuestionsInbox } from "./QuestionsInbox";
import { RewritePanel, type TailorSource } from "./RewritePanel";
import type { AiStatus } from "./types";
import { useAiStatus } from "./useAiStatus";
import "./private-ai.css";

type View = "tailor" | "jobs" | "questions" | "context";

function StatusBar({ status, failed }: { status: AiStatus | null; failed: boolean }) {
  if (failed && !status)
    return (
      <p className="rta-note" role="status">
        The rewrite service isn't answering yet. Anything already saved shows here once it is; the keyword
        steps in Tailor still work.
      </p>
    );
  if (!status) return null;
  const notes: ReactNode[] = [];
  if (!status.runner.installed)
    notes.push(
      <p key="runner" className="rta-note" role="status">
        The rewrite runner isn't installed on the server yet. You can add jobs now; they wait in the queue and
        run once it's set up.
      </p>,
    );
  else if (status.budget.verdict === "hold")
    notes.push(
      <p key="hold" className="rta-note" role="status">
        Budget hold: nothing runs until the plan budget allows it. Jobs keep their place in the queue.
      </p>,
    );
  return (
    <div className="rta-status">
      {notes}
      <dl className="rta-status__facts">
        <div>
          <dt>Now</dt>
          <dd>
            {status.active
              ? `Running: ${PHASE_LABELS[status.active.phase]}`
              : status.queued > 0
                ? `${status.queued} queued. ${waitText(status.waitReason)}`
                : "Idle"}
          </dd>
        </div>
        <div>
          <dt>Runs today</dt>
          <dd className="num">
            {status.today.runs} of {status.today.cap}
          </dd>
        </div>
        {status.model && (
          <div>
            <dt>Model</dt>
            <dd>{status.model}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export interface PrivateAiProps {
  /** The public keyword steps, rendered as the Tailor view. */
  tailorView: ReactNode;
  source: TailorSource;
  /** API base (tests); defaults to the build's. */
  base?: string | null;
}

export default function PrivateAi({ tailorView, source, base = API_BASE }: PrivateAiProps) {
  const api = useMemo(() => makeApi(base), [base]);
  const { status, failed, refresh } = useAiStatus(api);
  const [view, setView] = useState<View>("tailor");
  const [selected, setSelected] = useState<string | null>(null);
  const { show, toast } = useToast();
  const onToast = useCallback((m: string) => show(m), [show]);
  const changeSeq = status?.changeSeq;
  const waiting = openQuestionCount(status);
  const openJob = useCallback((id: string) => {
    setSelected(id);
    setView("jobs");
  }, []);

  return (
    <ApiContext.Provider value={api}>
      <div className="rta">
        <nav className="rta-views" aria-label="Resume tailor">
          {(
            [
              ["tailor", "Tailor"],
              ["jobs", "Jobs"],
              ["questions", "Questions"],
              ["context", "My context"],
            ] as [View, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="rta-views__tab"
              aria-current={view === id ? "page" : undefined}
              onClick={() => setView(id)}
            >
              {label}
              {id === "questions" && waiting > 0 && (
                <span className="rta-count num">
                  <span className="visually-hidden">, </span>
                  {waiting}
                  <span className="visually-hidden"> open</span>
                </span>
              )}
            </button>
          ))}
        </nav>
        {view === "tailor" ? (
          <>
            {tailorView}
            <NeedsApi base={base}>
              <RewritePanel
                source={source}
                onSent={(ids) => {
                  show(
                    ids.length === 1 ? "Job added to the queue." : `${ids.length} jobs added to the queue.`,
                    "ok",
                  );
                  setSelected(ids.length === 1 ? ids[0] : null);
                  setView("jobs");
                  refresh();
                }}
              />
            </NeedsApi>
          </>
        ) : (
          <NeedsApi base={base}>
            <StatusBar status={status} failed={failed} />
            {view === "jobs" && (
              <JobsView
                changeSeq={changeSeq}
                selected={selected}
                onSelect={setSelected}
                onChanged={refresh}
                onToast={onToast}
              />
            )}
            {view === "questions" && (
              <QuestionsInbox
                changeSeq={changeSeq}
                onChanged={refresh}
                onOpenJob={openJob}
                onToast={onToast}
              />
            )}
            {view === "context" && (
              <>
                <ContextView changeSeq={changeSeq} onOpenJob={openJob} onToast={onToast} />
                <AiPrivacySection onToast={onToast} />
              </>
            )}
          </NeedsApi>
        )}
        <Toast {...toast} />
      </div>
    </ApiContext.Provider>
  );
}
