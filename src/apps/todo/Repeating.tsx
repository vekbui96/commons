import type { ReactNode } from "react";
import { shortDate, type Day } from "./dates";
import { EditIcon } from "./icons";
import { schedule } from "./model";
import type { Repeat } from "./types";

export interface RepeatingProps {
  running: Repeat[];
  ended: Repeat[];
  today: Day;
  isOpen: (id: string) => boolean;
  onEdit: (repeat: Repeat) => void;
  onDelete: (repeat: Repeat) => void;
  /** The edit form of one that is open. */
  panel: (repeat: Repeat) => ReactNode;
}

function when(repeat: Repeat, today: Day): string {
  const from = repeat.startDay > today ? `, from ${shortDate(repeat.startDay)}` : "";
  const until = repeat.endDay === null ? "" : `, until ${shortDate(repeat.endDay)}`;
  return `${schedule(repeat.weekdays)}${from}${until}`;
}

/** Every repeating to-do in one place, to change or stop. Closed until asked for. */
export function Repeating({ running, ended, today, isOpen, onEdit, onDelete, panel }: RepeatingProps) {
  return (
    <details className="ui-disclosure td-repeating">
      <summary className="ui-disclosure__summary">
        Repeating <span className="num td-muted">{running.length}</span>
      </summary>
      <div className="ui-disclosure__body">
        <div className="td-repeating__body">
          {running.length === 0 && <p className="td-muted">Nothing repeats at the moment.</p>}
          <ul className="td-list" aria-label="Repeating">
            {running.map((repeat) => (
              <li key={repeat.id} className="td-row" id={`td-all-${repeat.id}`}>
                <div className="td-row__main">
                  <div className="td-repeating__what">
                    <p className="td-row__text">{repeat.text}</p>
                    <p className="td-row__meta">{when(repeat, today)}</p>
                  </div>
                  <button
                    type="button"
                    className="td-iconbutton"
                    aria-label={`Edit ${repeat.text}`}
                    aria-expanded={isOpen(repeat.id)}
                    onClick={() => onEdit(repeat)}
                  >
                    <EditIcon />
                  </button>
                </div>
                {isOpen(repeat.id) && <div className="td-panel">{panel(repeat)}</div>}
              </li>
            ))}
          </ul>
          {ended.length > 0 && (
            <>
              <h3 className="td-group__title td-repeating__ended">Ended</h3>
              <ul className="td-list" aria-label="Ended">
                {ended.map((repeat) => (
                  <li key={repeat.id} className="td-row">
                    <div className="td-row__main">
                      <div className="td-repeating__what">
                        <p className="td-row__text td-muted">{repeat.text}</p>
                        <p className="td-row__meta">{when(repeat, today)}</p>
                      </div>
                      <button
                        type="button"
                        className="ui-button ui-button--ghost"
                        aria-label={`Delete ${repeat.text} with its past`}
                        onClick={() => onDelete(repeat)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </details>
  );
}
