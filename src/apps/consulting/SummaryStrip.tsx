import { hours, money } from "./model";
import type { Summary } from "./types";

export interface SummaryStripProps {
  summary: Summary;
}

/** The three numbers at the top (open deals + value, hours this month, money owed) and the backup note. */
export function SummaryStrip({ summary }: SummaryStripProps) {
  return (
    <section className="cs-summary" aria-label="Summary">
      <dl className="cs-summary__stats">
        <div>
          <dt>Open deals</dt>
          <dd>
            <span className="num cs-summary__big">{summary.openDeals}</span>
            <span className="num cs-summary__sub">{money(summary.openValueCents, { whole: true })}</span>
          </dd>
        </div>
        <div>
          <dt>Hours this month</dt>
          <dd>
            <span className="num cs-summary__big">{hours(summary.minutesThisMonth)}</span>
            <span className="cs-summary__sub">
              <span className="num">{hours(summary.minutesThisWeek)}</span> this week
            </span>
          </dd>
        </div>
        <div>
          <dt>Owed to you</dt>
          <dd>
            <span className="num cs-summary__big">{money(summary.owedCents, { whole: true })}</span>
            <span className="cs-summary__sub">
              <span className="num">{money(summary.paidThisMonthCents, { whole: true })}</span> paid this
              month
            </span>
          </dd>
        </div>
      </dl>
      {summary.backup.offsite === false && (
        <p className="cs-muted cs-summary__backup" role="note">
          No offsite backup yet: {summary.backup.file} is only backed up on this machine.
        </p>
      )}
    </section>
  );
}
