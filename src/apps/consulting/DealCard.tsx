import { useId } from "react";
import { Card, Select } from "@/ui";
import { dueState, LOST_LABEL, money, shortDate, STAGE_LABEL } from "./model";
import { STAGES, type Deal, type Stage } from "./types";

/** An open deal's next step and date, flagged when overdue, due today or missing. Always a word, never colour alone. */
export function NextStepLine({ deal, today }: { deal: Deal; today: string }) {
  const due = dueState(deal, today);
  if (due === null) return null;
  if (due === "missing")
    return (
      <span className="cs-next">
        <span className="ui-badge ui-badge--sm ui-badge--warn">No next step</span>
        {deal.nextStep && <span>{deal.nextStep}</span>}
        {deal.nextDate && <span className="num">{shortDate(deal.nextDate, today)}</span>}
      </span>
    );
  return (
    <span className="cs-next">
      {due === "overdue" && <span className="ui-badge ui-badge--sm ui-badge--danger">Overdue</span>}
      {due === "today" && <span className="ui-badge ui-badge--sm">Today</span>}
      <span>{deal.nextStep}</span>
      <span className="num cs-muted">{shortDate(deal.nextDate!, today)}</span>
    </span>
  );
}

export interface StageSelectProps {
  stage: Stage;
  onMove: (stage: Stage) => void;
  label?: string;
  disabled?: boolean;
}

/** "Move to" for a deal: every other stage (Ve can correct a mistake). Lost asks for a reason first. */
export function StageSelect({ stage, onMove, label = "Stage", disabled }: StageSelectProps) {
  const id = useId();
  return (
    <span className="cs-stage-select">
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <Select
        id={id}
        value={stage}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value as Stage;
          if (next !== stage) onMove(next);
        }}
      >
        {STAGES.map((s) => (
          <option key={s} value={s}>
            {s === stage ? STAGE_LABEL[s] : `Move to ${STAGE_LABEL[s]}`}
          </option>
        ))}
      </Select>
    </span>
  );
}

export interface DealCardProps {
  deal: Deal;
  today: string;
  onOpen: (id: string) => void;
  onMove: (deal: Deal, stage: Stage) => void;
  busy?: boolean;
}

/** One deal on the pipeline: title, client, value, next step (flagged), and a stage move. */
export function DealCard({ deal, today, onOpen, onMove, busy }: DealCardProps) {
  return (
    <Card as="article" className="cs-deal" aria-busy={busy || undefined}>
      <button type="button" className="cs-deal__open" onClick={() => onOpen(deal.id)}>
        <span className="cs-deal__title">{deal.title}</span>
        <span className="cs-muted">{deal.clientName}</span>
      </button>
      {deal.valueCents === null ? (
        <p className="cs-muted">No value yet</p>
      ) : (
        <p className="num cs-deal__value">{money(deal.valueCents, { whole: true })}</p>
      )}
      {deal.stage === "lost" && deal.lostReason && (
        <p className="cs-muted">Lost: {LOST_LABEL[deal.lostReason]}</p>
      )}
      <NextStepLine deal={deal} today={today} />
      <StageSelect
        stage={deal.stage}
        disabled={busy}
        label={`Stage of ${deal.title}`}
        onMove={(s) => onMove(deal, s)}
      />
    </Card>
  );
}
