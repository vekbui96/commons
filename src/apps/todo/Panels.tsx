import {
  useEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Button, Field, Input } from "@/ui";
import { shortDate, type Day } from "./dates";
import { DownIcon, UpIcon } from "./icons";
import { firstDue, scheduleInWords, TEXT_MAX, weekdayOf } from "./model";
import { RepeatPicker } from "./RepeatPicker";
import type { Weekday } from "./types";

/** What an open edit form holds. Kept by the page, so changing day or a failed save loses nothing. */
export interface EditForm {
  text: string;
  /** "" while the date box is cleared. Not used for repeats. */
  day: Day | "";
  weekdays: Weekday[] | null;
  /** The id a repeat made from this to-do gets, the same on every try. */
  repeatId: string;
  /** That repeat may already be there from an earlier try. */
  tried?: boolean;
  saving?: boolean;
  error?: string | null;
}

interface FormProps {
  form: EditForm;
  onForm: (patch: Partial<EditForm>) => void;
  onSave: () => void;
  onClose: () => void;
}

/** The form's frame: text first, Save and Cancel last, Esc closes it when nothing was changed. */
function Panel({
  form,
  onForm,
  onSave,
  onClose,
  label,
  dirty,
  quick,
  children,
}: FormProps & { label: string; dirty: boolean; quick: ReactNode; children?: ReactNode }) {
  const text = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) text.current?.focus();
  }, []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || dirty) return;
    // Otherwise Esc leaves the app.
    event.preventDefault();
    onClose();
  };
  return (
    <form className="td-form" onSubmit={submit} onKeyDown={onKeyDown} aria-label={label}>
      <div className="td-quick">{quick}</div>
      <Field label="Text">
        <Input
          ref={text}
          value={form.text}
          onChange={(e) => onForm({ text: e.target.value })}
          maxLength={TEXT_MAX}
          autoComplete="off"
        />
      </Field>
      {children}
      {form.error && (
        <p className="td-error" role="alert">
          Not saved. {form.error}
        </p>
      )}
      <div className="td-form__end">
        <Button type="submit" disabled={form.saving}>
          {form.saving ? "Saving…" : form.error ? "Try again" : "Save"}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Keeps the focus on a button whose row has just moved. */
function movedBy(event: MouseEvent<HTMLButtonElement>, move: () => void) {
  const button = event.currentTarget;
  move();
  requestAnimationFrame(() => button.focus());
}

export interface ItemPanelProps extends FormProps {
  text: string;
  day: Day;
  done: boolean;
  today: Day;
  dirty: boolean;
  /** Up and down within the day; omitted where there is no order (left over, done). */
  order?: { first: boolean; last: boolean; move: (by: -1 | 1) => void };
  /** Quick moves, e.g. "Tomorrow". */
  moves: { label: string; go: () => void }[];
  onDelete: () => void;
}

export function ItemPanel({ order, moves, onDelete, text, day, done, today, ...frame }: ItemPanelProps) {
  const { form, onForm } = frame;
  const start = form.day && form.day > today ? form.day : today;
  const first = form.weekdays && firstDue(form.weekdays, start);
  return (
    <Panel
      {...frame}
      label={`Edit ${text}`}
      quick={
        <>
          {order && (
            <>
              <button
                type="button"
                className="ui-button ui-button--secondary"
                aria-label="Move up"
                aria-disabled={order.first}
                onClick={(e) => !order.first && movedBy(e, () => order.move(-1))}
              >
                <UpIcon />
              </button>
              <button
                type="button"
                className="ui-button ui-button--secondary"
                aria-label="Move down"
                aria-disabled={order.last}
                onClick={(e) => !order.last && movedBy(e, () => order.move(1))}
              >
                <DownIcon />
              </button>
            </>
          )}
          {moves.map((m) => (
            <Button key={m.label} variant="secondary" onClick={m.go}>
              {m.label}
            </Button>
          ))}
          <button
            type="button"
            className="ui-button ui-button--danger-outline td-quick__delete"
            onClick={onDelete}
          >
            Delete
          </button>
        </>
      }
    >
      {!done && (
        <>
          <Field label="Day">
            <Input
              type="date"
              required
              value={form.day}
              min={day < today ? day : today}
              max="2100-12-31"
              onChange={(e) => onForm({ day: e.target.value })}
            />
          </Field>
          <div className="td-form__group">
            <p className="ui-field__label td-form__label">Repeat</p>
            <RepeatPicker
              label="Repeat"
              value={form.weekdays}
              onChange={(weekdays) => onForm({ weekdays })}
              weekday={weekdayOf(start)}
            />
            {form.weekdays && first && (
              <p className="td-hint">
                Repeats {scheduleInWords(form.weekdays)}, starting {shortDate(first)}.
              </p>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}

export interface RepeatPanelProps extends FormProps {
  text: string;
  dirty: boolean;
  today: Day;
  /** It has a last day already. */
  stopping: boolean;
  /** Omitted before its first day. */
  onStop?: () => void;
  onKeepGoing: () => void;
  onDelete: () => void;
}

export function RepeatPanel(props: RepeatPanelProps) {
  const { text, today, stopping, onStop, onKeepGoing, onDelete, ...frame } = props;
  const { form, onForm } = frame;
  return (
    <Panel
      {...frame}
      label={`Edit ${text}, which repeats`}
      quick={
        <>
          {stopping ? (
            <Button variant="secondary" onClick={onKeepGoing}>
              Keep repeating
            </Button>
          ) : (
            onStop && (
              <Button variant="secondary" onClick={onStop}>
                Stop repeating
              </Button>
            )
          )}
          <button
            type="button"
            className="ui-button ui-button--danger-outline td-quick__delete"
            onClick={onDelete}
          >
            Delete with its past
          </button>
        </>
      }
    >
      <div className="td-form__group">
        <p className="ui-field__label td-form__label">Repeat</p>
        <RepeatPicker
          noOnce
          label="Repeat"
          value={form.weekdays}
          onChange={(weekdays) => onForm({ weekdays })}
          weekday={weekdayOf(today)}
        />
        <p className="td-hint">Changes count from today on. Earlier days stay as they were.</p>
      </div>
    </Panel>
  );
}
