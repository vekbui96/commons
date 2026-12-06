import { useState } from "react";
import { Button } from "@/ui";
import type { ConsultingApi } from "./api";
import { ClientForm } from "./ClientForm";
import { DealCard } from "./DealCard";
import { DealForm } from "./DealForm";
import { errorText } from "./model";
import { NotesTimeline } from "./NotesTimeline";
import type { Say } from "./say";
import { useLoad } from "./useLoad";
import { useMoveDeal } from "./useMoveDeal";

export interface ClientPageProps {
  api: ConsultingApi;
  id: string;
  today: string;
  onBack: () => void;
  onOpenDeal: (id: string) => void;
  say: Say;
}

/** One client: details, their deals, and the notes timeline. */
export function ClientPage({ api, id, today, onBack, onOpenDeal, say }: ClientPageProps) {
  const data = useLoad(() => api.client(id), id);
  const [mode, setMode] = useState<"view" | "edit" | "deal">("view");
  const { move, busyId, dialog } = useMoveDeal(api, () => void data.reload(), say);
  const warn = (err: unknown) => say(errorText(err), "danger");
  const fail = (err: unknown): never => {
    say(errorText(err), "danger");
    throw err;
  };

  const back = (
    <button type="button" className="cs-back" onClick={onBack}>
      ← Consulting
    </button>
  );
  if (data.state === "loading")
    return (
      <div className="cs-page">
        {back}
        <p className="cs-muted" role="status">
          Loading…
        </p>
      </div>
    );
  if (!data.data)
    return (
      <div className="cs-page">
        {back}
        <div className="ui-notice ui-notice--danger" role="alert">
          <p className="ui-notice__title">Couldn't load this client</p>
          <p className="ui-notice__text">{errorText(data.error)}</p>
        </div>
      </div>
    );

  const { client, deals, notes } = data.data;
  const details = (
    [
      ["Company", client.company],
      ["How they found you", client.source],
      ["Email", client.email],
      ["Phone", client.phone],
      ["Other contact", client.contact],
    ] as const
  ).filter(([, v]) => v);
  const dealTitles = Object.fromEntries(deals.map((d) => [d.id, d.title]));

  return (
    <div className="cs-page">
      {back}
      <header className="cs-page__head">
        <h2>{client.name}</h2>
        <div className="cs-actions">
          <Button variant="secondary" onClick={() => setMode(mode === "edit" ? "view" : "edit")}>
            Edit
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (!window.confirm(`Delete ${client.name} with all their deals, notes, time and invoices?`))
                return;
              api.deleteClient(client.id).then(() => {
                say(`Deleted ${client.name}`, "ok");
                onBack();
              }, warn);
            }}
          >
            Delete
          </Button>
        </div>
      </header>

      {mode === "edit" ? (
        <ClientForm
          client={client}
          onCancel={() => setMode("view")}
          onSave={(input) =>
            api.updateClient(client.id, input).then(() => {
              setMode("view");
              say("Saved", "ok");
              void data.reload();
            }, fail)
          }
        />
      ) : details.length > 0 ? (
        <dl className="cs-details">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="cs-muted">No details yet.</p>
      )}

      <section className="cs-section" aria-labelledby="cs-client-deals">
        <div className="cs-section__head">
          <h3 id="cs-client-deals">Deals</h3>
          <Button variant="secondary" onClick={() => setMode(mode === "deal" ? "view" : "deal")}>
            New deal
          </Button>
        </div>
        {mode === "deal" && (
          <DealForm
            clients={[client]}
            clientId={client.id}
            onCancel={() => setMode("view")}
            onSave={(input) =>
              api.createDeal(input).then((deal) => {
                setMode("view");
                say(`Added ${deal.title}`, "ok");
                void data.reload();
              }, fail)
            }
          />
        )}
        {deals.length === 0 ? (
          <p className="cs-muted">No deals yet.</p>
        ) : (
          <ul className="cs-deal-grid">
            {deals.map((d) => (
              <li key={d.id}>
                <DealCard deal={d} today={today} onOpen={onOpenDeal} onMove={move} busy={busyId === d.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cs-section" aria-labelledby="cs-client-notes">
        <h3 id="cs-client-notes">Notes</h3>
        <NotesTimeline
          notes={notes}
          dealTitles={dealTitles}
          onAdd={(kind, body) =>
            api.addNote({ clientId: client.id, kind, body }).then(() => void data.reload(), fail)
          }
          onDelete={(note) => {
            if (!window.confirm("Delete this note?")) return;
            api.deleteNote(note.id).then(() => void data.reload(), warn);
          }}
        />
      </section>
      {dialog}
    </div>
  );
}
