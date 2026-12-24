import { Link } from "react-router";
import { Button, cx } from "@/ui";
import type { Today } from "./today";

export interface TodayPanelProps {
  today: Today;
  onRetry: () => void;
}

/** What is waiting, what is being built, and which sources didn't answer. */
export function TodayPanel({ today, onRetry }: TodayPanelProps) {
  return (
    <section className="today" aria-labelledby="today-headline" aria-busy={today.loading}>
      <h2 className="ui-poster today__headline" id="today-headline">
        {today.headline}
      </h2>
      {today.rows.length > 0 && (
        <ul className="today__rows">
          {today.rows.map((row) => (
            <li key={row.key}>
              <Link className={cx("today__row", row.quiet && "today__row--quiet")} to={row.to}>
                <span className="today__text">{row.text}</span>
                <span className="today__side">{row.side}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {today.problems.length > 0 && (
        <div className="today__problems">
          <ul>
            {today.problems.map((p) => (
              <li key={p.name}>{p.text}</li>
            ))}
          </ul>
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </section>
  );
}
