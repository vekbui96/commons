import { useEffect, useRef, useState } from "react";
import { Button, cx } from "@/ui";
import type { Day } from "./dates";
import { canRetry, errorText, opInWords } from "./model";
import type { Failure } from "./store";

export interface Notice {
  text: string;
  undo?: () => void;
}

export const NOTICE_MS = 10_000;

export interface BarProps {
  /** Changes that weren't saved: they stay until tried again or discarded. */
  failed: readonly Failure[];
  today: Day;
  notice: Notice | null;
  onRetry: () => void;
  onDiscard: () => void;
  onUndo: () => void;
  onDismiss: () => void;
}

/** At the bottom of the screen: what wasn't saved, or what just happened with an Undo. */
export function Bar({ failed, today, notice, onRetry, onDiscard, onUndo, onDismiss }: BarProps) {
  const undo = useRef<HTMLButtonElement>(null);
  const [held, setHeld] = useState(false);
  const failing = failed.length > 0;
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  // The button that was pressed has gone with its row: Undo is the next thing to reach.
  useEffect(() => {
    if (!notice) setHeld(false);
    else if (notice.undo && (!document.activeElement || document.activeElement === document.body))
      undo.current?.focus({ preventScroll: true });
  }, [notice]);

  // Goes by itself, but never from under a pointer or the keyboard.
  useEffect(() => {
    if (!notice || held || failing) return;
    const timer = setTimeout(() => dismiss.current(), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, held, failing]);

  const again = failed.some((f) => canRetry(f.error));
  return (
    <div className="td-bar-region">
      <div role="alert">
        {failing && (
          <div className={cx("td-bar", "td-bar--failed")}>
            <p className="td-bar__text">
              <span className="td-strong">
                {failed.length === 1
                  ? `${opInWords(failed[0]!.op, today)}.`
                  : `${failed.length} changes weren't saved.`}
              </span>{" "}
              {errorText(failed[0]!.error)}
            </p>
            <div className="td-bar__actions">
              {again && (
                <Button variant="secondary" onClick={onRetry}>
                  Try again
                </Button>
              )}
              <button type="button" className="ui-button ui-button--ghost" onClick={onDiscard}>
                {again ? "Discard" : "OK"}
              </button>
            </div>
          </div>
        )}
      </div>
      {notice && !failing && (
        <div
          className="td-bar"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <p className="td-bar__text">{notice.text}</p>
          <div className="td-bar__actions">
            {notice.undo && (
              <Button ref={undo} variant="secondary" onClick={onUndo}>
                Undo
              </Button>
            )}
            <button type="button" className="ui-button ui-button--ghost" onClick={onDismiss}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
