import { NextStepLine } from "./DealCard";
import { money } from "./model";
import type { Deal, Today } from "./types";

export interface TodayListProps {
  today: Today;
  onOpen: (id: string) => void;
}

function Group({
  title,
  deals,
  date,
  onOpen,
}: {
  title: string;
  deals: Deal[];
  date: string;
  onOpen: (id: string) => void;
}) {
  if (deals.length === 0) return null;
  return (
    <div className="cs-today__group">
      <h3 className="cs-today__head">
        {title} <span className="num cs-muted">{deals.length}</span>
      </h3>
      <ul className="ui-list ui-list--ruled">
        {deals.map((d) => (
          <li key={d.id} className="ui-listrow">
            <button
              type="button"
              className="ui-listrow__link ui-listrow__link--no-mark"
              onClick={() => onOpen(d.id)}
            >
              <span className="ui-listrow__text">
                <span className="ui-listrow__title">
                  {d.title} <span className="cs-muted">· {d.clientName}</span>
                </span>
                <span className="ui-listrow__desc">
                  <NextStepLine deal={d} today={date} />
                </span>
              </span>
              <span className="ui-listrow__end">
                <span className="num cs-muted">
                  {d.valueCents === null ? "" : money(d.valueCents, { whole: true })}
                </span>
                <span className="ui-listrow__arrow" aria-hidden="true">
                  →
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Today": overdue follow-ups, those due today, and open deals with no next step. */
export function TodayList({ today, onOpen }: TodayListProps) {
  const empty = today.overdue.length + today.dueToday.length + today.needsNextStep.length === 0;
  return (
    <section className="cs-today" aria-labelledby="cs-today-title">
      <h2 id="cs-today-title">Today</h2>
      {empty ? (
        <p className="cs-muted">Nothing due today, and every open deal has a next step.</p>
      ) : (
        <>
          <Group title="Overdue" deals={today.overdue} date={today.date} onOpen={onOpen} />
          <Group title="Due today" deals={today.dueToday} date={today.date} onOpen={onOpen} />
          <Group title="No next step" deals={today.needsNextStep} date={today.date} onOpen={onOpen} />
        </>
      )}
    </section>
  );
}
