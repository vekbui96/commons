import { useState } from "react";
import { Button } from "@/ui";
import type { ConsultingApi } from "./api";
import { ClientForm } from "./ClientForm";
import { ClientList } from "./ClientList";
import { DealForm } from "./DealForm";
import { errorText } from "./model";
import { Pipeline } from "./Pipeline";
import { SummaryStrip } from "./SummaryStrip";
import { TodayList } from "./TodayList";
import { useLoad } from "./useLoad";
import { useMoveDeal } from "./useMoveDeal";
import type { Say } from "./say";

export interface OverviewProps {
  api: ConsultingApi;
  today: string;
  view: "pipeline" | "clients";
  onView: (view: "pipeline" | "clients") => void;
  onOpenDeal: (id: string) => void;
  onOpenClient: (id: string) => void;
  say: Say;
}

/** The tab's front page: summary strip, Today, then the pipeline or the client list. */
export function Overview({ api, today, view, onView, onOpenDeal, onOpenClient, say }: OverviewProps) {
  const data = useLoad(
    () =>
      Promise.all([api.summary(today), api.today(today), api.deals(), api.clients()]).then(
        ([summary, todayLists, deals, clients]) => ({ summary, todayLists, deals, clients }),
      ),
    today,
  );
  const [adding, setAdding] = useState<"deal" | "client" | null>(null);
  const { move, busyId, dialog } = useMoveDeal(api, () => void data.reload(), say);

  if (data.state === "loading")
    return (
      <p className="cs-muted" role="status">
        Loading…
      </p>
    );
  if (!data.data)
    return (
      <div className="ui-notice ui-notice--danger" role="alert">
        <p className="ui-notice__title">Couldn't load the consulting data</p>
        <p className="ui-notice__text">{errorText(data.error)}</p>
        <Button variant="secondary" onClick={() => void data.reload()}>
          Try again
        </Button>
      </div>
    );

  const { summary, todayLists, deals, clients } = data.data;
  return (
    <div className="cs-overview">
      <SummaryStrip summary={summary} />
      <TodayList today={todayLists} onOpen={onOpenDeal} />

      <section className="cs-section" aria-labelledby="cs-work-title">
        <div className="cs-section__head">
          <h2 id="cs-work-title" className="visually-hidden">
            {view === "pipeline" ? "Pipeline" : "Clients"}
          </h2>
          <div className="ui-segmented" role="group" aria-label="Show">
            <button
              type="button"
              className="ui-segmented__option"
              aria-pressed={view === "pipeline"}
              onClick={() => onView("pipeline")}
            >
              Pipeline
            </button>
            <button
              type="button"
              className="ui-segmented__option"
              aria-pressed={view === "clients"}
              onClick={() => onView("clients")}
            >
              Clients <span className="num">{clients.length}</span>
            </button>
          </div>
          <div className="cs-actions">
            <Button variant="secondary" onClick={() => setAdding(adding === "client" ? null : "client")}>
              New client
            </Button>
            <Button onClick={() => setAdding(adding === "deal" ? null : "deal")}>New deal</Button>
          </div>
        </div>

        {adding === "client" && (
          <ClientForm
            onCancel={() => setAdding(null)}
            onSave={(input) =>
              api.createClient(input).then(
                (client) => {
                  setAdding(null);
                  say(`Added ${client.name}`, "ok");
                  onOpenClient(client.id);
                },
                (err: unknown) => {
                  say(errorText(err), "danger");
                  throw err;
                },
              )
            }
          />
        )}
        {adding === "deal" && (
          <DealForm
            clients={clients}
            onCancel={() => setAdding(null)}
            onSave={(input) =>
              api.createDeal(input).then(
                (deal) => {
                  setAdding(null);
                  say(`Added ${deal.title}`, "ok");
                  void data.reload();
                },
                (err: unknown) => {
                  say(errorText(err), "danger");
                  throw err;
                },
              )
            }
          />
        )}

        {view === "pipeline" ? (
          <Pipeline deals={deals} today={today} onOpen={onOpenDeal} onMove={move} busyId={busyId} />
        ) : (
          <ClientList clients={clients} onOpen={onOpenClient} />
        )}
      </section>
      {dialog}
    </div>
  );
}
