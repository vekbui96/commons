import { useCallback, useEffect, useId, useState } from "react";
import { ApiError } from "@/api/client";
import { Button, Field, Input } from "@/ui";
import { errorMessage, useAiApi } from "./api";
import { when } from "./labels";
import type { Fact } from "./types";

interface Draft {
  topic: string;
  aliases: string;
  has: boolean;
  text: string;
}

const toDraft = (f?: Fact): Draft => ({
  topic: f?.topic ?? "",
  aliases: f?.aliases.join(", ") ?? "",
  has: f?.has ?? true,
  text: f?.text ?? "",
});

const splitAliases = (s: string) =>
  s
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, 20);

function FactForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: Draft;
  submitLabel: string;
  busy: boolean;
  onSubmit: (d: Draft) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [d, setD] = useState(initial);
  return (
    <form
      className="rta-fact-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (d.topic.trim()) onSubmit(d);
      }}
    >
      <div className="rta-fields">
        <Field label="Topic">
          <Input
            value={d.topic}
            maxLength={120}
            required
            onChange={(e) => setD({ ...d, topic: e.target.value })}
          />
        </Field>
        <Field label="Aliases" hint="Comma separated, e.g. postgres, sql">
          <Input value={d.aliases} onChange={(e) => setD({ ...d, aliases: e.target.value })} />
        </Field>
      </div>
      <fieldset className="rta-answer__set">
        <legend className="ui-field__label">Do you have it?</legend>
        <div className="rta-choices">
          {[
            { v: true, l: "Yes" },
            { v: false, l: "No" },
          ].map((c) => (
            <label key={c.l} className="rta-choice">
              <input
                type="radio"
                name={`${id}-has`}
                checked={d.has === c.v}
                onChange={() => setD({ ...d, has: c.v })}
              />
              <span>{c.l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Details">
        <textarea
          className="ui-input rta-textarea"
          rows={2}
          maxLength={2000}
          value={d.text}
          onChange={(e) => setD({ ...d, text: e.target.value })}
        />
      </Field>
      <div className="rta-actions">
        <Button type="submit" disabled={busy || !d.topic.trim()}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** My context: saved facts, used to pre-answer questions on new jobs. */
export function ContextView({
  changeSeq,
  onOpenJob,
  onToast,
}: {
  changeSeq: number | undefined;
  onOpenJob: (id: string) => void;
  onToast: (m: string) => void;
}) {
  const api = useAiApi();
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(() => {
    api.facts().then(
      (f) => {
        setFacts(f);
        setLoadError("");
      },
      (err) => setLoadError(errorMessage(err)),
    );
  }, [api]);

  useEffect(load, [load, changeSeq]);

  const act = async (fn: () => Promise<unknown>, ok: string): Promise<boolean> => {
    setBusy(true);
    setError("");
    setConflictId(null);
    try {
      await fn();
      onToast(ok);
      load();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError && err.code === "fact_conflict" && typeof err.body.factId === "string")
        setConflictId(err.body.factId);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const payload = (d: Draft) => ({
    topic: d.topic.trim(),
    aliases: splitAliases(d.aliases),
    has: d.has,
    text: d.text.trim(),
  });

  const conflict = conflictId ? facts?.find((f) => f.id === conflictId) : undefined;

  return (
    <section className="rta-context" aria-labelledby="rta-context-title">
      <h2 id="rta-context-title" className="rta-h2">
        My context
      </h2>
      <p className="rta-muted">
        Facts you've confirmed. New jobs are pre-answered from them when the topic or an alias matches. They
        never expire; delete any you don't want used.
      </p>

      {adding ? (
        <FactForm
          key={formKey}
          initial={toDraft()}
          submitLabel="Save fact"
          busy={busy}
          onCancel={() => setAdding(false)}
          onSubmit={(d) =>
            void act(() => api.addFact(payload(d)), "Fact saved.").then((ok) => {
              if (ok) {
                setAdding(false);
                setFormKey((k) => k + 1);
              }
            })
          }
        />
      ) : (
        <div className="rta-actions">
          <Button onClick={() => setAdding(true)}>Add a fact</Button>
        </div>
      )}

      {error && (
        <div className="rta-error" role="alert">
          <p>{error}</p>
          {conflict && (
            <Button
              variant="secondary"
              onClick={() => {
                setEditing(conflict.id);
                setAdding(false);
                setError("");
                setConflictId(null);
              }}
            >
              Edit “{conflict.topic}” instead
            </Button>
          )}
        </div>
      )}

      {loadError && !facts && <p className="rta-error">{loadError}</p>}
      {facts && facts.length === 0 && (
        <p className="rta-empty-note">No saved facts yet. Answers you give to questions are saved here.</p>
      )}
      {facts && facts.length > 0 && (
        <ul className="rta-facts">
          {facts.map((f) => (
            <li key={f.id} className="rta-fact">
              {editing === f.id ? (
                <FactForm
                  initial={toDraft(f)}
                  submitLabel="Save changes"
                  busy={busy}
                  onCancel={() => setEditing(null)}
                  onSubmit={(d) =>
                    void act(() => api.patchFact(f.id, payload(d)), "Fact updated.").then((ok) => {
                      if (ok) setEditing(null);
                    })
                  }
                />
              ) : (
                <>
                  <p className="rta-fact__topic">
                    <strong>{f.topic}</strong>{" "}
                    <span className="rta-badge" data-tone={f.has ? "ok" : undefined}>
                      {f.has ? "Yes" : "No"}
                    </span>
                  </p>
                  {f.text && <p className="rta-fact__text">{f.text}</p>}
                  {f.aliases.length > 0 && <p className="rta-muted">Also matches: {f.aliases.join(", ")}</p>}
                  <p className="rta-muted">
                    {f.sourceJobId ? (
                      <>
                        From a job{f.sourceDate ? ` on ${when(f.sourceDate)}` : ""}.{" "}
                        <button type="button" className="rta-link" onClick={() => onOpenJob(f.sourceJobId!)}>
                          Open that job
                        </button>
                      </>
                    ) : (
                      `Added by hand${f.createdAt ? ` on ${when(f.createdAt)}` : ""}.`
                    )}
                  </p>
                  {deleting === f.id ? (
                    <div className="rta-confirm">
                      <p>Delete “{f.topic}”? Versions that already used it keep their copy.</p>
                      <div className="rta-actions">
                        <Button
                          variant="danger"
                          disabled={busy}
                          onClick={() =>
                            void act(() => api.deleteFact(f.id), "Fact deleted.").then(() =>
                              setDeleting(null),
                            )
                          }
                        >
                          Yes, delete
                        </Button>
                        <Button variant="secondary" onClick={() => setDeleting(null)} autoFocus>
                          Keep it
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="rta-actions">
                      <Button
                        variant="secondary"
                        aria-label={`Edit ${f.topic}`}
                        onClick={() => setEditing(f.id)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        aria-label={`Delete ${f.topic}`}
                        onClick={() => setDeleting(f.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
