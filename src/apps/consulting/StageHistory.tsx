import { LOST_LABEL, STAGE_LABEL, when } from "./model";
import type { StageChange } from "./types";

export interface StageHistoryProps {
  history: StageChange[];
}

/** Every stage a deal went through, oldest first (the first entry is when it was created). */
export function StageHistory({ history }: StageHistoryProps) {
  return (
    <ol className="cs-history" aria-label="Stage history">
      {history.map((h, i) => (
        <li key={`${h.at}-${i}`}>
          <span className="cs-history__what">
            {h.from === null
              ? `Created as ${STAGE_LABEL[h.to]}`
              : `${STAGE_LABEL[h.from]} → ${STAGE_LABEL[h.to]}`}
            {h.lostReason && ` (${LOST_LABEL[h.lostReason]})`}
          </span>
          <span className="num cs-muted">{when(h.at)}</span>
        </li>
      ))}
    </ol>
  );
}
