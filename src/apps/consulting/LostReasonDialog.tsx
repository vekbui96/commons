import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/ui";
import { LOST_LABEL } from "./model";
import { LOST_REASONS, type LostReason } from "./types";

export interface LostReasonDialogProps {
  /** The deal being marked lost; null keeps the dialog closed. */
  dealTitle: string | null;
  onConfirm: (reason: LostReason, note: string) => void;
  onCancel: () => void;
}

/** "Why was it lost?": one tap on a reason marks the deal lost; the note is optional and goes first. */
export function LostReasonDialog({ dealTitle, onConfirm, onCancel }: LostReasonDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState("");
  const titleId = useId();
  const noteId = useId();
  const open = dealTitle !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setNote("");
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="ui-dialog ui-dialog--sheet"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      {open && (
        <div className="ui-dialog__body">
          <h2 id={titleId} className="ui-dialog__title">
            Why was it lost?
          </h2>
          <p className="ui-dialog__text">{dealTitle}: pick a reason to mark it lost.</p>
          <div className="ui-field cs-dialog-field">
            <label className="ui-field__label" htmlFor={noteId}>
              Note (optional)
            </label>
            <textarea
              id={noteId}
              className="ui-input ui-input--area"
              rows={2}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="cs-reasons" role="group" aria-label="Lost reason">
            {LOST_REASONS.map((r) => (
              <Button key={r} variant="secondary" onClick={() => onConfirm(r, note.trim())}>
                {LOST_LABEL[r]}
              </Button>
            ))}
          </div>
          <div className="ui-dialog__actions">
            <Button variant="secondary" onClick={onCancel}>
              Keep it open
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
