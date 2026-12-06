import { DealCard } from "./DealCard";
import { groupByStage, money, STAGE_LABEL, type StageGroup } from "./model";
import type { Deal, Stage } from "./types";

export interface PipelineProps {
  deals: Deal[];
  today: string;
  onOpen: (id: string) => void;
  onMove: (deal: Deal, stage: Stage) => void;
  busyId?: string | null;
}

function Column({ group, ...rest }: { group: StageGroup } & Omit<PipelineProps, "deals">) {
  const headingId = `cs-stage-${group.stage}`;
  return (
    <section className="cs-col" aria-labelledby={headingId}>
      <h3 id={headingId} className="cs-col__head">
        <span>{STAGE_LABEL[group.stage]}</span>
        <span className="num cs-muted">
          {group.deals.length}
          {group.valueCents > 0 && ` · ${money(group.valueCents, { whole: true })}`}
        </span>
      </h3>
      {group.deals.length === 0 ? (
        <p className="cs-muted cs-col__empty">No deals</p>
      ) : (
        <ul className="cs-col__list">
          {group.deals.map((deal) => (
            <li key={deal.id}>
              <DealCard
                deal={deal}
                today={rest.today}
                onOpen={rest.onOpen}
                onMove={rest.onMove}
                busy={rest.busyId === deal.id}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The pipeline: a board by stage on wide screens, the same columns stacked as a
 * list grouped by stage on a phone (CSS only). Closed deals (done, lost) sit
 * below, folded.
 */
export function Pipeline({ deals, ...rest }: PipelineProps) {
  const { open, closed } = groupByStage(deals);
  const closedCount = closed.reduce((s, g) => s + g.deals.length, 0);
  return (
    <div className="cs-pipeline">
      <div className="cs-board">
        {open.map((group) => (
          <Column key={group.stage} group={group} {...rest} />
        ))}
      </div>
      {closedCount > 0 && (
        <details className="cs-closed">
          <summary>
            Closed deals <span className="num cs-muted">({closedCount})</span>
          </summary>
          <div className="cs-board cs-board--closed">
            {closed.map((group) => (
              <Column key={group.stage} group={group} {...rest} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
