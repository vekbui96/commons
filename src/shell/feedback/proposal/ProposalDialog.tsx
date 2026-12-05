import { useEffect, useId, useRef, type ClipboardEvent, type MouseEvent } from "react";
import { Button, Field, Input } from "@/ui";
import { PROPOSAL_LIMITS, type Item, type ProposalVisibility } from "../api";
import { closeIcon } from "../tools";
import { useScreenshotUrl } from "../useScreenshotUrl";
import { AUDIENCES, type FormErrors, type ProposalForm } from "./form";
import { imageFromClipboard } from "./image";
import type { Focus } from "./ProposalRoot";

export interface ProposalDialogProps {
  visibility: ProposalVisibility;
  form: ProposalForm;
  errors: FormErrors;
  loading: boolean;
  sketches: readonly Item[];
  noteFor: (item: Item) => string;
  problem: string | null;
  busy: boolean;
  sent: boolean;
  focus: Focus;
  onChange: (next: Partial<ProposalForm>) => void;
  /** A field lost focus: a chance to save the draft. */
  onBlur: () => void;
  onNote: (item: Item, note: string) => void;
  onNoteBlur: (item: Item) => void;
  onRemoveSketch: (item: Item) => void;
  onAddSketch: () => void;
  onImage: (file: File) => void;
  onSubmit: () => void;
  onClose: () => void;
}

/**
 * "Propose an app": name, what it does, audience, must-haves and optional
 * sketches, then Send. Same look as the Live feedback review form. A native
 * modal <dialog>: focus moves in and stays in; the root puts it back on close.
 */
export function ProposalDialog(props: ProposalDialogProps) {
  const { visibility, form, errors, loading, sketches, problem, busy, sent, focus } = props;
  const { onChange, onBlur, onClose } = props;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const nameId = useId();
  const summaryId = useId();
  const audienceId = useId();
  const mustId = useId();
  const sketchesId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  // Focus on open, and after a sketch: the name field, the new sketch's note, or "Add sketch".
  // Once per focus request (a new sketch may render a moment after the request).
  const focused = useRef<Focus | null>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || sent || focused.current === focus) return;
    const selector =
      focus.kind === "sketch"
        ? `#pp-note-${focus.id}`
        : focus.kind === "add-sketch"
          ? "[data-add-sketch]"
          : `[id="${focus.kind === "summary" ? summaryId : nameId}"]`;
    const target = dialog.querySelector<HTMLElement>(selector);
    if (!target) return;
    target.focus();
    focused.current = focus;
  }, [focus, sketches, sent, nameId, summaryId]);

  // Once sent, the form is gone: focus the confirmation.
  useEffect(() => {
    if (sent) dialogRef.current?.querySelector<HTMLElement>(".fb-sent__lede")?.focus();
  }, [sent]);

  // A click on the backdrop is ignored, so a stray click never loses typing.
  function onClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) event.preventDefault();
  }

  function onPaste(event: ClipboardEvent<HTMLDialogElement>) {
    const file = imageFromClipboard(event.clipboardData);
    if (!file || sent) return;
    event.preventDefault();
    props.onImage(file);
  }

  const title = visibility === "private" ? "Propose a private app" : "Propose a public app";
  const lines = form.mustHaves;
  const summaryLeft = PROPOSAL_LIMITS.summary - form.summary.length;

  function setLine(i: number, value: string) {
    onChange({ mustHaves: lines.map((line, at) => (at === i ? value : line)) });
  }

  function removeLine(i: number) {
    const next = lines.filter((_, at) => at !== i);
    onChange({ mustHaves: next.length > 0 ? next : [""] });
    // Focus stays in the list: the line that took its place, or "Add a must-have".
    requestAnimationFrame(() => {
      const list = dialogRef.current?.querySelectorAll<HTMLInputElement>("[data-must-have]");
      const target = list?.[Math.min(i, (list?.length ?? 1) - 1)];
      target?.focus();
    });
  }

  function addLine() {
    onChange({ mustHaves: [...lines, ""] });
    requestAnimationFrame(() => {
      const list = dialogRef.current?.querySelectorAll<HTMLInputElement>("[data-must-have]");
      list?.[list.length - 1]?.focus();
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className="fb-review pp-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={onClick}
      onPaste={onPaste}
    >
      <div className="fb-review__body">
        <header className="fb-review__head">
          <h2 className="fb-review__title" id={titleId}>
            {sent ? "Proposal sent" : title}
          </h2>
          <button
            type="button"
            className="fb-icon-button"
            aria-label={sent ? "Close" : "Close (your draft stays)"}
            title={sent ? "Close" : "Close (your draft stays)"}
            onClick={onClose}
          >
            {closeIcon}
          </button>
        </header>

        {sent ? (
          <div className="fb-sent">
            <p className="fb-sent__lede" tabIndex={-1}>
              Sent. Claude will write a plan for you to approve in Ops.
            </p>
            <div className="fb-review__actions pp-actions--sent">
              <Button onClick={onClose}>Close</Button>
            </div>
          </div>
        ) : (
          <form
            className="pp-form"
            noValidate
            aria-busy={loading || busy}
            onSubmit={(event) => {
              event.preventDefault();
              props.onSubmit();
            }}
          >
            <p className="fb-review__lede">
              {visibility === "private"
                ? "Claude writes a plan from this for you to approve in Ops. Nothing is built before you approve."
                : "Claude writes a plan for you to approve in Ops. It's built in private Commons first; making it public needs its own approval."}
            </p>

            <Field label="Name" error={errors.name}>
              <Input
                id={nameId}
                value={form.name}
                maxLength={PROPOSAL_LIMITS.name}
                autoComplete="off"
                placeholder="A short name"
                onChange={(event) => onChange({ name: event.target.value })}
                onBlur={onBlur}
              />
            </Field>

            <Field
              label="What it does"
              error={errors.summary}
              hint={summaryLeft < 200 ? `${summaryLeft} characters left` : undefined}
            >
              <textarea
                id={summaryId}
                className="ui-input pp-summary"
                rows={4}
                maxLength={PROPOSAL_LIMITS.summary}
                value={form.summary}
                placeholder="What should it do, and why?"
                onChange={(event) => onChange({ summary: event.target.value })}
                onBlur={onBlur}
              />
            </Field>

            <fieldset className="pp-fieldset">
              <legend className="ui-field__label" id={audienceId}>
                Who it's for
              </legend>
              <div className="ui-segmented pp-segmented" role="group" aria-labelledby={audienceId}>
                {AUDIENCES.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    className="ui-segmented__option"
                    aria-pressed={form.audience === value}
                    onClick={() => onChange({ audience: value })}
                    onBlur={onBlur}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="pp-fieldset">
              <legend className="ui-field__label" id={mustId}>
                Must-haves <span className="pp-optional">(optional)</span>
              </legend>
              <ul className="pp-lines" aria-labelledby={mustId}>
                {lines.map((line, i) => {
                  const error = errors.mustHaves?.[i];
                  const removable = lines.length > 1 || line !== "";
                  return (
                    <li key={i} className={removable ? "pp-line" : "pp-line pp-line--solo"}>
                      <Input
                        data-must-have=""
                        aria-label={`Must-have ${i + 1}`}
                        aria-invalid={error ? true : undefined}
                        value={line}
                        maxLength={PROPOSAL_LIMITS.mustHave}
                        placeholder={i === 0 ? "One thing it has to do" : undefined}
                        onChange={(event) => setLine(i, event.target.value)}
                        onBlur={onBlur}
                        onKeyDown={(event) => {
                          // Enter on the last filled line adds the next one, instead of sending.
                          if (event.key === "Enter") {
                            event.preventDefault();
                            if (
                              i === lines.length - 1 &&
                              line.trim() &&
                              lines.length < PROPOSAL_LIMITS.mustHaves
                            )
                              addLine();
                          }
                        }}
                      />
                      {removable && (
                        <button
                          type="button"
                          className="fb-icon-button pp-line__remove"
                          aria-label={`Remove must-have ${i + 1}`}
                          title="Remove"
                          onClick={() => removeLine(i)}
                        >
                          {closeIcon}
                        </button>
                      )}
                      {error && <p className="ui-field__error pp-line__error">{error}</p>}
                    </li>
                  );
                })}
              </ul>
              {lines.length < PROPOSAL_LIMITS.mustHaves && (
                <button type="button" className="pp-add" onClick={addLine}>
                  + Add a must-have
                </button>
              )}
            </fieldset>

            <section className="pp-sketches" aria-labelledby={sketchesId}>
              <h3 className="ui-field__label pp-sketches__title" id={sketchesId}>
                Sketches <span className="pp-optional">(optional)</span>
              </h3>
              <p className="pp-hint">
                Screenshot any page that shows what you mean, or paste or upload an image.
              </p>
              {sketches.length > 0 && (
                <ol className="fb-items">
                  {sketches.map((item) => (
                    <Sketch
                      key={item.id}
                      item={item}
                      note={props.noteFor(item)}
                      onNote={(note) => props.onNote(item, note)}
                      onBlur={() => props.onNoteBlur(item)}
                      onRemove={() => props.onRemoveSketch(item)}
                    />
                  ))}
                </ol>
              )}
              <div className="pp-sketch-actions">
                <Button variant="secondary" data-add-sketch="" disabled={busy} onClick={props.onAddSketch}>
                  Add sketch
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => fileRef.current?.click()}>
                  Upload an image
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="visually-hidden"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) props.onImage(file);
                  }}
                />
              </div>
            </section>

            {/* In the sticky bar, so a problem is in view wherever the form is scrolled. */}
            <div className="fb-review__actions">
              <Button variant="secondary" onClick={onClose} disabled={busy}>
                Keep as draft
              </Button>
              <Button type="submit" disabled={busy || loading}>
                {busy ? "Working…" : "Send proposal"}
              </Button>
              <p className="fb-review__problem pp-problem" role="alert">
                {problem}
              </p>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}

interface SketchProps {
  item: Item;
  note: string;
  onNote: (note: string) => void;
  onBlur: () => void;
  onRemove: () => void;
}

function Sketch({ item, note, onNote, onBlur, onRemove }: SketchProps) {
  const thumb = useScreenshotUrl(item);
  return (
    <li className="fb-item">
      <div className="fb-item__media">
        {item.screenshot && thumb ? (
          <img
            className="fb-item__thumb"
            src={thumb}
            alt={`Sketch ${item.position}`}
            width={item.screenshot.width}
            height={item.screenshot.height}
          />
        ) : (
          <span className="fb-item__nothumb">{item.screenshot ? "Loading sketch…" : "No image"}</span>
        )}
      </div>
      <div className="fb-item__fields">
        <Field label={`What sketch ${item.position} shows (optional)`}>
          <textarea
            id={`pp-note-${item.id}`}
            className="ui-input fb-item__note"
            rows={2}
            maxLength={4000}
            value={note}
            placeholder="e.g. like this list, but with dates"
            onChange={(event) => onNote(event.target.value)}
            onBlur={onBlur}
          />
        </Field>
        <div className="fb-item__actions">
          <button type="button" className="fb-link-button" onClick={onRemove}>
            Remove sketch {item.position}
          </button>
        </div>
      </div>
    </li>
  );
}
