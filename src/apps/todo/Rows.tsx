import type { ReactNode } from "react";
import { cx } from "@/ui";
import { EditIcon, RepeatIcon } from "./icons";

export interface RowProps {
  /** Unique on the page: the row's element id is `td-<id>`. */
  id: string;
  text: string;
  done: boolean;
  /** Repeats: the schedule, shown with the repeat sign. */
  repeats?: string;
  /** Under the text: where it came from. */
  meta?: ReactNode;
  onTick: (done: boolean) => void;
  /** Omit for a row that can't be edited here. */
  onEdit?: () => void;
  editing?: boolean;
  /** Buttons under the text (left-over rows). */
  actions?: ReactNode;
  /** The open edit form. */
  children?: ReactNode;
}

/** One to-do: tap it anywhere to tick it, the pencil to change it. */
export function TodoRow(props: RowProps) {
  const { id, text, done, repeats, meta, onTick, onEdit, editing = false, actions, children } = props;
  const metaId = `td-${id}-meta`;
  const panelId = `td-${id}-panel`;
  const hasMeta = Boolean(repeats ?? meta);
  return (
    <li className={cx("td-row", done && "is-done")} id={`td-${id}`}>
      <div className="td-row__main">
        <label className="td-row__label">
          <input
            type="checkbox"
            className="td-check"
            checked={done}
            onChange={(e) => onTick(e.target.checked)}
            aria-describedby={hasMeta ? metaId : undefined}
          />
          <span className="td-row__text">{text}</span>
        </label>
        {onEdit && (
          <button
            type="button"
            className="td-iconbutton"
            aria-label={`Edit ${text}`}
            aria-expanded={editing}
            aria-controls={editing ? panelId : undefined}
            onClick={onEdit}
          >
            <EditIcon />
          </button>
        )}
      </div>
      {(hasMeta || actions) && (
        <div className="td-row__under">
          {hasMeta && (
            <p className="td-row__meta" id={metaId}>
              {repeats && <RepeatIcon />}
              {repeats ?? meta}
            </p>
          )}
          {actions}
        </div>
      )}
      {editing && (
        <div className="td-panel" id={panelId}>
          {children}
        </div>
      )}
    </li>
  );
}
