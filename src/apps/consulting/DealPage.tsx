import { useState } from "react";
import { ApiError } from "@/api/client";
import { Button, Field, Input } from "@/ui";
import type { ConsultingApi } from "./api";
import { NextStepLine, StageSelect } from "./DealCard";
import { EngagementForm } from "./EngagementForm";
import { EngagementView } from "./EngagementView";
import { errorText, LOST_LABEL, money, parseMoney, STAGE_LABEL } from "./model";
import { NotesTimeline } from "./NotesTimeline";
import { NextStepForm } from "./NextStepForm";
import type { Say } from "./say";
import { StageHistory } from "./StageHistory";
import { useLoad } from "./useLoad";
import { useMoveDeal } from "./useMoveDeal";
import type { Deal } from "./types";

export interface DealPageProps {
  api: ConsultingApi;
  id: string;
  today: string;
  onBack: () => void;
  onOpenClient: (id: string) => void;
  say: Say;
}

function EngagementBlock({
  api,
  id,
  today,
  say,
}: {
  api: ConsultingApi;
  id: string;
  today: string;
  say: Say;
}) {
  const data = useLoad(() => api.engagement(id), id);
  const warn = (err: unknown) => say(errorText(err), "danger");
  const fail = (err: unknown): never => {
    warn(err);
    throw err;
  };
  const after = () => void data.reload();
  if (!data.data)
    return data.state === "loading" ? (
      <p className="cs-muted" role="status">
        Loading the engagement…
      </p>
    ) : (
      <p className="cs-muted" role="alert">
        Couldn't load this engagement: {errorText(data.error)}
      </p>
    );
  const { engagement, time, invoices } = data.data;
  return (
    <EngagementView
      engagement={engagement}
      time={time}
      invoices={invoices}
      today={today}
      onAddTime={(date, minutes, note) =>
        api.addTime({ engagementId: id, date, minutes, ...(note ? { note } : {}) }).then(() => {
          say("Time added", "ok");
          after();
        }, fail)
      }
      onDeleteTime={(entry) => {
        if (!window.confirm("Delete this time entry?")) return;
        api.deleteTime(entry.id).then(after, warn);
      }}
      onAddInvoice={(iv) =>
        api.addInvoice({ engagementId: id, ...iv }).then(() => {
          say(`Invoice ${iv.number} recorded`, "ok");
          after();
        }, fail)
      }
      onMarkPaid={(iv, paidDate) => void api.updateInvoice(iv.id, { paidDate }).then(after, warn)}
      onDeleteInvoice={(iv) => {
        if (!window.confirm(`Delete invoice ${iv.number}?`)) return;
        api.deleteInvoice(iv.id).then(after, warn);
      }}
    />
  );
}

function DealEdit({
  deal,
  onSave,
  onCancel,
}: {
  deal: Deal;
  onSave: (title: string, valueCents: number | null) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(deal.title);
  const [value, setValue] = useState(deal.valueCents === null ? "" : String(deal.valueCents / 100));
  const cents = value.trim() ? parseMoney(value) : null;
  const bad = value.trim() !== "" && cents === null;
  return (
    <form
      className="cs-form"
      aria-label="Edit deal"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim() || bad) return;
        void onSave(title.trim(), cents).catch(() => undefined);
      }}
    >
      <div className="cs-form__row">
        <Field label="Title" className="cs-form__grow">
          <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field
          label="Value (USD)"
          className="cs-form__narrow"
          {...(bad ? { error: "An amount like 4,500." } : {})}
        >
          <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
      </div>
      <div className="cs-actions">
        <Button type="submit" disabled={!title.trim() || bad}>
          Save
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** One deal: stage and its history, next step, notes, engagements with time and invoices. */
export function DealPage({ api, id, today, onBack, onOpenClient, say }: DealPageProps) {
  const data = useLoad(() => api.deal(id), id);
  const [mode, setMode] = useState<"view" | "edit" | "engage">("view");
  const { move, busyId, dialog } = useMoveDeal(api, () => void data.reload(), say);
  const warn = (err: unknown) => say(errorText(err), "danger");
  const fail = (err: unknown): never => {
    warn(err);
    throw err;
  };

  const back = (
    <button type="button" className="cs-back" onClick={onBack}>
      ← Consulting
    </button>
  );
  if (!data.data)
    return (
      <div className="cs-page">
        {back}
        {data.state === "loading" ? (
          <p className="cs-muted" role="status">
            Loading…
          </p>
        ) : (
          <div className="ui-notice ui-notice--danger" role="alert">
            <p className="ui-notice__title">Couldn't load this deal</p>
            <p className="ui-notice__text">{errorText(data.error)}</p>
          </div>
        )}
      </div>
    );

  const { deal, history, notes, engagements } = data.data;
  const canEngage = deal.stage === "active";

  return (
    <div className="cs-page">
      {back}
      <header className="cs-page__head">
        <div>
          <h2>{deal.title}</h2>
          <p>
            <button type="button" className="cs-link" onClick={() => onOpenClient(deal.clientId)}>
              {deal.clientName}
            </button>
            <span className="cs-muted"> · </span>
            <span className="num">{money(deal.valueCents, { whole: true })}</span>
          </p>
        </div>
        <div className="cs-actions">
          <StageSelect
            stage={deal.stage}
            nextStages={deal.nextStages}
            disabled={busyId === deal.id}
            onMove={(s) => move(deal, s)}
          />
          <Button variant="secondary" onClick={() => setMode(mode === "edit" ? "view" : "edit")}>
            Edit
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (!window.confirm(`Delete ${deal.title} with its engagements, time and invoices?`)) return;
              api.deleteDeal(deal.id).then(() => {
                say(`Deleted ${deal.title}`, "ok");
                onBack();
              }, warn);
            }}
          >
            Delete
          </Button>
        </div>
      </header>

      <p className="cs-stage-line">
        <span className="ui-badge ui-badge--sm">{STAGE_LABEL[deal.stage]}</span>
        {deal.stage === "lost" && deal.lostReason && (
          <span>
            {LOST_LABEL[deal.lostReason]}
            {deal.lostNote && <span className="cs-muted">: {deal.lostNote}</span>}
          </span>
        )}
        <NextStepLine deal={deal} today={today} />
      </p>

      {mode === "edit" && (
        <DealEdit
          deal={deal}
          onCancel={() => setMode("view")}
          onSave={(title, valueCents) =>
            api.updateDeal(deal.id, { title, valueCents }).then(() => {
              setMode("view");
              void data.reload();
            }, fail)
          }
        />
      )}

      {deal.open && (
        <section className="cs-section" aria-labelledby="cs-next-title">
          <h3 id="cs-next-title">Next step</h3>
          <NextStepForm
            key={`${deal.nextStep}|${deal.nextDate}`}
            nextStep={deal.nextStep}
            nextDate={deal.nextDate}
            onSave={(nextStep, nextDate) =>
              api.updateDeal(deal.id, { nextStep, nextDate }).then(() => {
                say("Next step saved", "ok");
                void data.reload();
              }, fail)
            }
          />
        </section>
      )}

      <section className="cs-section" aria-labelledby="cs-eng-title">
        <div className="cs-section__head">
          <h3 id="cs-eng-title">Engagements</h3>
          {canEngage && mode !== "engage" && (
            <Button variant="secondary" onClick={() => setMode("engage")}>
              Start engagement
            </Button>
          )}
        </div>
        {!canEngage && (
          <p className="cs-muted">Engagements, time and invoices start once the deal is Active.</p>
        )}
        {canEngage && mode === "engage" && (
          <EngagementForm
            dealTitle={deal.title}
            today={today}
            onCancel={() => setMode("view")}
            onCreate={(input) =>
              api.createEngagement({ dealId: deal.id, ...input }).then(
                () => {
                  setMode("view");
                  say("Engagement started", "ok");
                  void data.reload();
                },
                (err: unknown) => {
                  if (err instanceof ApiError && err.code === "deal_not_active") void data.reload();
                  return fail(err);
                },
              )
            }
          />
        )}
        {canEngage && engagements.length === 0 && mode !== "engage" && (
          <p className="cs-muted">No engagement yet.</p>
        )}
        {engagements.map((e) => (
          <EngagementBlock key={e.id} api={api} id={e.id} today={today} say={say} />
        ))}
      </section>

      <section className="cs-section" aria-labelledby="cs-deal-notes">
        <h3 id="cs-deal-notes">Notes</h3>
        <NotesTimeline
          notes={notes}
          onAdd={(kind, body) =>
            api
              .addNote({ clientId: deal.clientId, dealId: deal.id, kind, body })
              .then(() => void data.reload(), fail)
          }
        />
      </section>

      <section className="cs-section" aria-labelledby="cs-history-title">
        <h3 id="cs-history-title">Stage history</h3>
        <StageHistory history={history} />
      </section>
      {dialog}
    </div>
  );
}
