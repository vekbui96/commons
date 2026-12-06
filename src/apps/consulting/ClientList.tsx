import type { Client } from "./types";

export interface ClientListProps {
  clients: Client[];
  onOpen: (id: string) => void;
}

/** Every client by name, with company, how they found Ve and their open deals. */
export function ClientList({ clients, onOpen }: ClientListProps) {
  if (clients.length === 0) return <p className="cs-muted">No clients yet.</p>;
  return (
    <ul className="ui-list ui-list--ruled" aria-label="Clients">
      {clients.map((c) => (
        <li key={c.id} className="ui-listrow">
          <button
            type="button"
            className="ui-listrow__link ui-listrow__link--no-mark"
            onClick={() => onOpen(c.id)}
          >
            <span className="ui-listrow__text">
              <span className="ui-listrow__title">{c.name}</span>
              <span className="ui-listrow__desc">
                {[c.company, c.source].filter(Boolean).join(" · ") || "No details yet"}
              </span>
            </span>
            <span className="ui-listrow__end">
              <span className="cs-muted">
                <span className="num">{c.openDeals}</span> open
              </span>
              <span className="ui-listrow__arrow" aria-hidden="true">
                →
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
