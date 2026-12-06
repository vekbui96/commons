import { Link } from "react-router-dom";
import { filterPlans, longDate, STATUS_LABEL, statusTone, type StatusFilter } from "./model";
import { STATUSES, type PlanSummary, type StatusCounts } from "./types";

export function StatusBadge({ status }: { status: PlanSummary["status"] }) {
  const tone = statusTone(status);
  return (
    <span
      className={`ui-badge ui-badge--sm${tone ? ` ui-badge--${tone}` : ""}`}
      data-status={status ?? "none"}
    >
      {STATUS_LABEL[status ?? "none"]}
    </span>
  );
}

export interface PlansBoardProps {
  plans: PlanSummary[];
  statuses: StatusCounts;
  filter: StatusFilter;
  onFilter: (filter: StatusFilter) => void;
}

/** Every plan as a card (newest first): title, date, status, phase, open questions. Filter by status. */
export function PlansBoard({ plans, statuses, filter, onFilter }: PlansBoardProps) {
  const shown = filterPlans(plans, filter);
  const filters: { id: StatusFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: plans.length },
    ...[...STATUSES, "none" as const].map((s) => ({
      id: s,
      label: STATUS_LABEL[s],
      count: statuses[s] ?? 0,
    })),
  ];
  return (
    <div className="pl-board">
      <div className="ui-tabs pl-filters" role="group" aria-label="Filter by status">
        {filters
          .filter((f) => f.id === "all" || f.count > 0 || f.id === filter)
          .map((f) => (
            <button
              key={f.id}
              type="button"
              className="ui-chip"
              aria-pressed={filter === f.id}
              onClick={() => onFilter(f.id)}
            >
              {f.label} <span className="num">{f.count}</span>
            </button>
          ))}
      </div>
      {shown.length === 0 ? (
        <p className="pl-muted">No plans with this status.</p>
      ) : (
        <ul className="pl-cards" aria-label="Plans">
          {shown.map((p) => (
            <li key={p.slug}>
              <Link className="ui-card pl-card" to={{ search: `?plan=${encodeURIComponent(p.slug)}` }}>
                <span className="pl-card__top">
                  <StatusBadge status={p.status} />
                  {p.phase && <span className="pl-muted">Phase {p.phase}</span>}
                </span>
                <span className="pl-card__title">{p.title}</span>
                <span className="pl-card__meta">
                  <span className="num pl-muted">{longDate(p.date) ?? "No date"}</span>
                  {p.openQuestions > 0 && (
                    <span className="pl-card__questions">
                      <span className="num">{p.openQuestions}</span> open{" "}
                      {p.openQuestions === 1 ? "question" : "questions"}
                    </span>
                  )}
                  {p.docs > 0 && (
                    <span className="pl-muted">
                      +<span className="num">{p.docs}</span> {p.docs === 1 ? "doc" : "docs"}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
