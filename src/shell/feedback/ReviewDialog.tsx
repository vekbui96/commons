import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";
import { Button, Field, Input, Select } from "@/ui";
import * as api from "./api";
import { areaGroups, type AreaGroup } from "./areas";
import { changesOf, editOf, type Edit } from "./edits";
import { closeIcon } from "./tools";
import type { useDraft } from "./useDraft";

type Draft = ReturnType<typeof useDraft>;

export interface ReviewDialogProps {
  draft: Draft;
  /** Adds an item with no screenshot (route, viewport and area from the page). */
  onAddNote: () => Promise<api.Item | null>;
  onClose: () => void;
  /** After a successful submit, when the person closes the confirmation. */
  onFinished: () => void;
}

/**
 * "Done": the draft as a form, one card per item (screenshot, note, area),
 * then Submit. After submit it shows where the batch stands (GET inbox).
 * A native modal <dialog>: focus moves in, stays in, and returns on close.
 */
export function ReviewDialog({ draft, onAddNote, onClose, onFinished }: ReviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const groups = useMemo(() => areaGroups(), []);
  const items = useMemo(() => draft.batch?.items ?? [], [draft.batch]);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<api.Batch | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>("textarea, [data-autofocus]")?.focus();
    return () => {
      if (dialog.open) dialog.close();
      returnTo?.focus();
    };
  }, []);

  // A new item (Add a note) gets focus once it renders.
  useEffect(() => {
    if (!focusId) return;
    const field = dialogRef.current?.querySelector<HTMLTextAreaElement>(`#fb-note-${focusId}`);
    if (field) {
      field.focus();
      setFocusId(null);
    }
  }, [focusId, items]);

  // Once sent, the submit button is gone: focus the confirmation instead.
  useEffect(() => {
    if (sent) dialogRef.current?.querySelector<HTMLElement>(".fb-sent__lede")?.focus();
  }, [sent]);

  const editFor = (item: api.Item) => edits[item.id] ?? editOf(item);

  function change(item: api.Item, next: Partial<Edit>) {
    setEdits((all) => ({ ...all, [item.id]: { ...editFor(item), ...next } }));
    if (next.note !== undefined && next.note.trim()) {
      setInvalid((s) => {
        const copy = new Set(s);
        copy.delete(item.id);
        return copy;
      });
    }
  }

  async function save(item: api.Item, edit: Edit = editFor(item)) {
    const patch = changesOf(item, edit);
    if (Object.keys(patch).length === 0) return;
    try {
      await draft.update(item.id, patch);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    }
  }

  async function remove(item: api.Item) {
    try {
      await draft.remove(item.id);
      setEdits(({ [item.id]: _gone, ...rest }) => rest);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    }
  }

  async function addNote() {
    setProblem(null);
    const item = await onAddNote();
    if (item) setFocusId(item.id);
  }

  async function submit() {
    setProblem(null);
    const missing = items.filter((item) => !editFor(item).note.trim());
    if (missing.length > 0) {
      setInvalid(new Set(missing.map((i) => i.id)));
      setProblem(
        missing.length === 1
          ? `Item ${missing[0]!.position} needs a note.`
          : `Items ${missing.map((i) => i.position).join(", ")} need a note.`,
      );
      dialogRef.current?.querySelector<HTMLTextAreaElement>(`#fb-note-${missing[0]!.id}`)?.focus();
      return;
    }
    setSending(true);
    try {
      for (const item of items) {
        const patch = changesOf(item, editFor(item));
        if (Object.keys(patch).length > 0) await draft.update(item.id, patch);
      }
      setSent(await draft.submit());
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  // A click on the <dialog> itself (not its content) is on the backdrop: ignored, so a
  // stray click never loses typing. Close and Escape still work.
  function onClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) event.preventDefault();
  }

  const close = sent ? onFinished : onClose;
  const count = items.length;

  return (
    <dialog
      ref={dialogRef}
      className="fb-review"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={onClick}
    >
      <div className="fb-review__body">
        <header className="fb-review__head">
          <h2 className="fb-review__title" id={titleId}>
            {sent ? "Feedback sent" : "Review feedback"}
          </h2>
          <button
            type="button"
            className="fb-icon-button"
            aria-label={sent ? "Close" : "Keep collecting"}
            title={sent ? "Close" : "Keep collecting"}
            onClick={close}
          >
            {closeIcon}
          </button>
        </header>

        {sent ? (
          <Sent batch={sent} />
        ) : (
          <>
            <p className="fb-review__lede">
              {count === 0
                ? "Nothing in this draft yet. Take a screenshot, or add a note without one."
                : `${count} ${count === 1 ? "item" : "items"} in this draft. Each needs a note; the area helps the loop route it.`}
            </p>
            {count > 0 && (
              <ol className="fb-items">
                {items.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    edit={editFor(item)}
                    groups={groups}
                    invalid={invalid.has(item.id)}
                    onChange={(next) => change(item, next)}
                    onSave={(edit) => void save(item, edit)}
                    onRemove={() => void remove(item)}
                  />
                ))}
              </ol>
            )}
            <p className="fb-review__problem" role="alert">
              {problem}
            </p>
            <div className="fb-review__actions">
              <Button variant="secondary" onClick={() => void addNote()} disabled={sending}>
                Add a note without a screenshot
              </Button>
              <Button onClick={() => void submit()} disabled={sending || count === 0} data-autofocus="">
                {sending
                  ? "Sending…"
                  : count > 0
                    ? `Submit ${count} ${count === 1 ? "item" : "items"}`
                    : "Submit"}
              </Button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

interface ItemCardProps {
  item: api.Item;
  edit: Edit;
  groups: readonly AreaGroup[];
  invalid: boolean;
  onChange: (next: Partial<Edit>) => void;
  onSave: (edit: Edit) => void;
  onRemove: () => void;
}

function ItemCard({ item, edit, groups, invalid, onChange, onSave, onRemove }: ItemCardProps) {
  const thumb = useScreenshotUrl(item);
  const noteId = `fb-note-${item.id}`;
  const left = api.LIMITS.note - edit.note.length;
  return (
    <li className="fb-item">
      <div className="fb-item__media">
        {item.screenshot ? (
          thumb ? (
            <img
              className="fb-item__thumb"
              src={thumb}
              alt={`Screenshot for item ${item.position}`}
              width={item.screenshot.width}
              height={item.screenshot.height}
            />
          ) : (
            <span className="fb-item__nothumb">Loading screenshot…</span>
          )
        ) : (
          <span className="fb-item__nothumb">No screenshot</span>
        )}
      </div>
      <div className="fb-item__fields">
        <p className="fb-item__meta">
          <span className="fb-item__num">Item {item.position}</span>
          <span className="fb-item__route num">{item.route}</span>
          <span className="fb-item__chip">{item.viewport === "mobile" ? "Mobile" : "Desktop"}</span>
        </p>
        <Field
          label="Note"
          error={invalid ? "Say what you'd change or what went wrong." : undefined}
          hint={left < 400 ? `${left} characters left` : undefined}
        >
          <textarea
            id={noteId}
            className="ui-input fb-item__note"
            rows={3}
            maxLength={api.LIMITS.note}
            value={edit.note}
            placeholder="What would you change here?"
            onChange={(event) => onChange({ note: event.target.value })}
            onBlur={() => onSave(edit)}
          />
        </Field>
        <div className="fb-item__area">
          <Field label="Area">
            <Select
              value={edit.app}
              onChange={(event) => {
                const next = { ...edit, app: event.target.value };
                onChange({ app: next.app });
                onSave(next);
              }}
            >
              {groups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="Part (optional)">
            <Input
              value={edit.part}
              maxLength={api.LIMITS.areaPart}
              placeholder="e.g. the legend"
              onChange={(event) => onChange({ part: event.target.value })}
              onBlur={() => onSave(edit)}
            />
          </Field>
        </div>
        <div className="fb-item__actions">
          <button type="button" className="fb-link-button" onClick={onRemove}>
            Remove item {item.position}
          </button>
        </div>
      </div>
    </li>
  );
}

/** A blob URL for an item's screenshot, fetched through the API (it needs the owner's identity). */
function useScreenshotUrl(item: api.Item): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const key = item.screenshot?.sha256 ?? null;
  useEffect(() => {
    if (!key) {
      setUrl(null);
      return;
    }
    let made: string | null = null;
    let cancelled = false;
    api.getScreenshot(item.batchId, item.id).then(
      (blob) => {
        if (cancelled) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      },
      () => {
        if (!cancelled) setUrl(null);
      },
    );
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [item.batchId, item.id, key]);
  return url;
}

const STATE_TEXT: Record<api.InboxState, string> = {
  submitted: "Waiting for the loop",
  "picked-up": "Picked up",
  planned: "Planned",
  done: "Done",
  rejected: "Rejected",
};

function when(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

/** After submit: a confirmation, then the inbox (where each sent batch stands). */
function Sent({ batch }: { batch: api.Batch }) {
  const [inbox, setInbox] = useState<api.Inbox | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    api.getInbox().then(
      (body) => !cancelled && setInbox(body),
      (err: unknown) => !cancelled && setProblem(api.describeError(err)),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const n = batch.items.length;
  return (
    <div className="fb-sent">
      <p className="fb-sent__lede" data-autofocus="" tabIndex={-1}>
        {n} {n === 1 ? "item" : "items"} went to the Commons loop. It turns them into plans you approve in
        Ops.
      </p>
      <h3 className="fb-sent__heading">Inbox</h3>
      {problem ? (
        <p className="fb-review__problem">{problem}</p>
      ) : !inbox ? (
        <p className="fb-muted">Loading…</p>
      ) : (
        <>
          {!inbox.spoolReady && (
            <p className="fb-review__problem">The loop's inbox folder isn't ready on the server yet.</p>
          )}
          <ul className="fb-inbox">
            {inbox.batches.slice(0, 8).map((b) => (
              <li key={b.id} className="fb-inbox__row" aria-current={b.id === batch.id || undefined}>
                <span className="fb-inbox__when">{when(b.submittedAt)}</span>
                <span className="fb-inbox__count num">
                  {b.itemCount} {b.itemCount === 1 ? "item" : "items"}
                </span>
                <span className="fb-inbox__state" data-state={b.inbox.state}>
                  {STATE_TEXT[b.inbox.state] ?? b.inbox.state}
                  {b.inbox.refs.length > 0 && <span className="num"> · {b.inbox.refs.join(", ")}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
