import { hours, money, shortDate } from "./model";
import { InvoiceList, type NewInvoice } from "./InvoiceList";
import { TimeEntryForm } from "./TimeEntryForm";
import type { Engagement, Invoice, TimeEntry } from "./types";

export interface EngagementViewProps {
  engagement: Engagement;
  time: TimeEntry[];
  invoices: Invoice[];
  today: string;
  onAddTime: (date: string, minutes: number, note: string) => Promise<void>;
  onDeleteTime: (entry: TimeEntry) => void;
  onAddInvoice: (invoice: NewInvoice) => Promise<void>;
  onMarkPaid: (invoice: Invoice, paidDate: string | null) => void;
  onDeleteInvoice: (invoice: Invoice) => void;
}

/** One engagement: terms, totals (earned, invoiced, paid, owed), time entries and tracked invoices. */
export function EngagementView({ engagement: e, time, invoices, today, ...on }: EngagementViewProps) {
  const t = e.totals;
  const terms =
    e.billing === "hourly" ? `Hourly, ${money(e.rateCents)} per hour` : `Fixed price, ${money(e.totalCents)}`;
  return (
    <section className="cs-engagement" aria-label={e.title}>
      <div className="cs-engagement__head">
        <h3>{e.title}</h3>
        <p className="cs-muted">
          {terms} · <span className="num">{shortDate(e.startDate, today)}</span>
          {e.endDate ? (
            <>
              {" "}
              to <span className="num">{shortDate(e.endDate, today)}</span>
            </>
          ) : (
            " onward"
          )}
        </p>
      </div>
      <dl className="cs-totals">
        <div>
          <dt>Hours worked</dt>
          <dd className="num">
            {hours(t.minutes)} <span className="cs-muted">({hours(t.weekMinutes)} this week)</span>
          </dd>
        </div>
        <div>
          <dt>Earned</dt>
          <dd className="num">{money(t.earnedCents)}</dd>
        </div>
        <div>
          <dt>Invoiced</dt>
          <dd className="num">{money(t.invoicedCents)}</dd>
        </div>
        <div>
          <dt>Paid</dt>
          <dd className="num">{money(t.paidCents)}</dd>
        </div>
        <div>
          <dt>Owed</dt>
          <dd className="num">{money(t.owedCents)}</dd>
        </div>
        <div>
          <dt>Not invoiced yet</dt>
          <dd className="num">{money(t.uninvoicedCents)}</dd>
        </div>
      </dl>

      <h4>Time</h4>
      <TimeEntryForm today={today} onAdd={on.onAddTime} />
      {time.length > 0 && (
        <ul className="cs-rows" aria-label="Time entries">
          {time.map((entry) => (
            <li key={entry.id} className="cs-rows__item">
              <span className="cs-rows__main">
                <span className="num">{shortDate(entry.date, today)}</span>
                {entry.note && <span className="cs-muted">{entry.note}</span>}
              </span>
              <span className="num cs-rows__amount">{hours(entry.minutes)}</span>
              <span className="cs-rows__actions">
                <button type="button" className="cs-link" onClick={() => on.onDeleteTime(entry)}>
                  Delete<span className="visually-hidden"> time entry</span>
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <h4>Invoices</h4>
      <InvoiceList
        invoices={invoices}
        today={today}
        onAdd={on.onAddInvoice}
        onMarkPaid={on.onMarkPaid}
        onDelete={on.onDeleteInvoice}
      />
    </section>
  );
}
