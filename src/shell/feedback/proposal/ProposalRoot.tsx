import { useCallback, useEffect, useState } from "react";
import type * as api from "../api";
import { routeOf } from "../areas";
import { captureBox, type Box } from "../capture";
import { SelectLayer } from "../SelectLayer";
import { emptyForm, formOf, isValid, toProposal, validate, type FormErrors, type ProposalForm } from "./form";
import { toPng } from "./image";
import { ProposalDialog } from "./ProposalDialog";
import { openProposal, useOpenProposal, type OpenProposal } from "./store";
import { useProposalDraft } from "./useProposalDraft";
import "./proposal.css";

/** Below this width the page itself counts as mobile. */
const PHONE_MAX = 640;

export interface ProposalRootProps {
  /** The element this root renders into; captures leave it out. */
  host: HTMLElement;
}

/** The proposal form while one is open (src/shell/feedback/proposal/store.ts). */
export function ProposalRoot({ host }: ProposalRootProps) {
  const open = useOpenProposal();
  return open ? <ProposalMode key={open.visibility} open={open} host={host} /> : null;
}

/** What gets focus when the dialog (re)opens: the name field, or a new sketch's note. */
export type Focus =
  { kind: "name" } | { kind: "summary" } | { kind: "sketch"; id: string } | { kind: "add-sketch" };

function ProposalMode({ open, host }: { open: OpenProposal; host: HTMLElement }) {
  const { visibility, returnTo } = open;
  const draft = useProposalDraft(visibility);
  const { load } = draft;
  const [form, setForm] = useState<ProposalForm>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sketching, setSketching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [focus, setFocus] = useState<Focus>({ kind: "name" });

  useEffect(() => {
    let cancelled = false;
    void load().then((batch) => {
      if (!cancelled && batch?.proposal) setForm(formOf(batch.proposal));
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const close = useCallback(() => {
    openProposal(null);
    // After this root is gone, back to the row that opened it.
    requestAnimationFrame(() => returnTo?.isConnected && returnTo.focus());
  }, [returnTo]);

  // Escape anywhere leaves the Screenshot tool, before the page sees it.
  useEffect(() => {
    if (!sketching) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setSketching(false);
      setFocus({ kind: "add-sketch" });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [sketching]);

  const noteFor = (item: api.Item) => notes[item.id] ?? item.note;

  /** Saves the proposal (creating the draft on the first save). Shows what's missing and returns null if it can't. */
  async function ensureSaved(why: string | null): Promise<api.Batch | null> {
    const found = validate(form);
    if (!isValid(found)) {
      if (why) {
        setErrors(found);
        setProblem(why);
        setFocus({ kind: found.name ? "name" : found.summary ? "summary" : "name" });
      }
      return null;
    }
    try {
      return await draft.save(toProposal(form, visibility));
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
      return null;
    }
  }

  /** Quiet autosave when a field loses focus: only once the name and summary are there. */
  function autosave() {
    if (isValid(validate(form))) void ensureSaved(null);
  }

  function change(next: Partial<ProposalForm>) {
    setForm((current) => ({ ...current, ...next }));
    setErrors((current) => {
      const copy = { ...current };
      if (next.name !== undefined) delete copy.name;
      if (next.summary !== undefined) delete copy.summary;
      if (next.mustHaves !== undefined) delete copy.mustHaves;
      return copy;
    });
  }

  async function startSketch() {
    setProblem(null);
    const saved = await ensureSaved("Give it a name and say what it does before adding a sketch.");
    if (saved) setSketching(true);
  }

  async function addPng(batch: api.Batch, png: Blob, viewport: api.Viewport) {
    // A sketch's note may stay empty; it has no area.
    const input: api.ItemInput = { note: "", area: null, route: routeOf(window.location.hash), viewport };
    const item = await draft.addSketch(batch, input, png);
    setFocus({ kind: "sketch", id: item.id });
  }

  async function capture(box: Box) {
    setBusy(true);
    try {
      const batch = draft.batch;
      if (!batch) throw new Error("The draft isn't saved yet.");
      // Wait a frame so the selection box is gone before the page is drawn.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const shot = await captureBox(document, box, (el) => el === host);
      await addPng(batch, shot.png, window.innerWidth < PHONE_MAX ? "mobile" : "desktop");
      setProblem(shot.gaps.length > 0 ? `${shot.gaps.join(" and ")} in the sketch may show up blank.` : null);
    } catch (err) {
      setProblem(`Couldn't add that sketch: ${err instanceof Error ? err.message : String(err)}`);
      setFocus({ kind: "add-sketch" });
    } finally {
      setBusy(false);
      setSketching(false);
    }
  }

  async function addImage(file: Blob) {
    setProblem(null);
    const batch = await ensureSaved("Give it a name and say what it does before adding a sketch.");
    if (!batch) return;
    setBusy(true);
    try {
      await addPng(batch, await toPng(file), "desktop");
    } catch (err) {
      setProblem(`Couldn't add that image: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveNote(item: api.Item) {
    const note = noteFor(item).trim();
    if (note === item.note) return;
    try {
      await draft.updateNote(item.id, note);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    }
  }

  async function removeSketch(item: api.Item) {
    try {
      await draft.removeSketch(item.id);
      setNotes(({ [item.id]: _gone, ...rest }) => rest);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    }
  }

  async function submit() {
    setProblem(null);
    const batch = await ensureSaved("Fix the fields marked above, then send it again.");
    if (!batch) return;
    setBusy(true);
    try {
      for (const item of batch.items) {
        const note = noteFor(item).trim();
        if (note !== item.note) await draft.updateNote(item.id, note);
      }
      await draft.submit(batch.id);
      setSent(true);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (sketching) {
    return (
      <div className="fb-root">
        <SelectLayer
          busy={busy}
          cancelLabel="goes back to the form"
          onSelect={(box) => void capture(box)}
          onCancel={() => {
            setSketching(false);
            setFocus({ kind: "add-sketch" });
          }}
        />
        <div className="fb-dock pp-dock">
          <p className="fb-status" role="status" aria-live="polite">
            {busy
              ? "Capturing…"
              : "Drag a box over what you mean. Enter: whole screen. Esc: back to the form."}
          </p>
          <button
            type="button"
            className="pp-add"
            disabled={busy}
            onClick={() => {
              setSketching(false);
              setFocus({ kind: "add-sketch" });
            }}
          >
            Back to the form
          </button>
        </div>
      </div>
    );
  }

  return (
    <ProposalDialog
      visibility={visibility}
      form={form}
      errors={errors}
      loading={draft.state.status === "loading"}
      sketches={draft.batch?.items ?? []}
      noteFor={noteFor}
      problem={problem ?? (draft.state.status === "error" ? draft.state.message : null)}
      busy={busy}
      sent={sent}
      focus={focus}
      onChange={change}
      onBlur={autosave}
      onNote={(item, note) => setNotes((all) => ({ ...all, [item.id]: note }))}
      onNoteBlur={(item) => void saveNote(item)}
      onRemoveSketch={(item) => void removeSketch(item)}
      onAddSketch={() => void startSketch()}
      onImage={(file) => void addImage(file)}
      onSubmit={() => void submit()}
      onClose={close}
    />
  );
}
