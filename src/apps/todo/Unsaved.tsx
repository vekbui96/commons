import { Button } from "@/ui";
import { dayInWords, type Day } from "./dates";
import { errorText, isAdd } from "./model";
import type { Failure } from "./store";

export interface UnsavedProps {
  /** New to-dos that didn't get through. */
  failed: readonly Failure[];
  /** The day on the page. */
  day: Day;
  today: Day;
  onRetry: () => void;
  onDiscard: (failure: Failure) => void;
}

/** New to-dos the server doesn't have, with the text as it was typed, right under the box. */
export function Unsaved({ failed, day, today, onRetry, onDiscard }: UnsavedProps) {
  if (failed.length === 0) return null;
  return (
    <section className="ui-notice ui-notice--danger" role="alert" aria-label="Not saved">
      <p className="td-strong">Not saved yet. {errorText(failed[0]!.error)}</p>
      <ul className="td-unsaved">
        {failed.map((failure) => {
          const { op } = failure;
          if (!isAdd(op)) return null;
          return (
            <li key={op.id}>
              <span className="td-unsaved__text">
                {op.text}
                {op.day !== day && <span className="td-muted"> (for {dayInWords(op.day, today)})</span>}
              </span>
              <button
                type="button"
                className="ui-button ui-button--ghost"
                aria-label={`Discard ${op.text}`}
                onClick={() => onDiscard(failure)}
              >
                Discard
              </button>
            </li>
          );
        })}
      </ul>
      <Button variant="secondary" onClick={onRetry}>
        {failed.length > 1 ? "Try all again" : "Try again"}
      </Button>
    </section>
  );
}
