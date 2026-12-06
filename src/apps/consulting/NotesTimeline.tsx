import { useId, useState } from "react";
import { Button, Select } from "@/ui";
import { NOTE_LABEL, when } from "./model";
import { NOTE_KINDS, type Note, type NoteKind } from "./types";

export interface NotesTimelineProps {
  notes: Note[];
  /** Deal titles by id, to say which deal a note is about. */
  dealTitles?: Record<string, string>;
  /** Adds a note; resolves when saved (the form clears), rejects to keep the text. */
  onAdd?: (kind: NoteKind, body: string) => Promise<void>;
  onDelete?: (note: Note) => void;
}

/** A client's (or deal's) notes, newest first: calls, emails, meetings, decisions, notes. */
export function NotesTimeline({ notes, dealTitles = {}, onAdd, onDelete }: NotesTimelineProps) {
  const [kind, setKind] = useState<NoteKind>("note");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const kindId = useId();
  const bodyId = useId();

  return (
    <div className="cs-notes">
      {onAdd && (
        <form
          className="cs-form cs-notes__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!body.trim()) return;
            setSaving(true);
            onAdd(kind, body.trim()).then(
              () => {
                setBody("");
                setSaving(false);
              },
              () => setSaving(false),
            );
          }}
        >
          <div className="cs-form__row">
            <div className="ui-field cs-form__narrow">
              <label className="ui-field__label" htmlFor={kindId}>
                Kind
              </label>
              <Select id={kindId} value={kind} onChange={(e) => setKind(e.target.value as NoteKind)}>
                {NOTE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {NOTE_LABEL[k]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="ui-field cs-form__grow">
              <label className="ui-field__label" htmlFor={bodyId}>
                What happened
              </label>
              <textarea
                id={bodyId}
                className="ui-input ui-input--area"
                rows={2}
                maxLength={10000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Button type="submit" disabled={saving || !body.trim()}>
              {saving ? "Saving…" : "Add note"}
            </Button>
          </div>
        </form>
      )}
      {notes.length === 0 ? (
        <p className="cs-muted">No notes yet.</p>
      ) : (
        <ol className="cs-timeline" aria-label="Notes">
          {notes.map((n) => (
            <li key={n.id} className="cs-timeline__item" data-kind={n.kind}>
              <p className="cs-timeline__meta">
                <span
                  className={
                    n.kind === "decision" ? "ui-badge ui-badge--sm ui-badge--ok" : "ui-badge ui-badge--sm"
                  }
                >
                  {NOTE_LABEL[n.kind]}
                </span>
                <span className="num cs-muted">{when(n.at)}</span>
                {n.dealId && dealTitles[n.dealId] && (
                  <span className="cs-muted">· {dealTitles[n.dealId]}</span>
                )}
              </p>
              <p className="cs-timeline__body">{n.body}</p>
              {onDelete && (
                <button type="button" className="cs-link" onClick={() => onDelete(n)}>
                  Delete<span className="visually-hidden"> this note</span>
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
