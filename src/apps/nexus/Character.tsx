import { useCallback, useEffect, useState } from "react";
import { Button, Field, Input, Select, Toast, useToast } from "@/ui";
import type { NexusApi } from "./api";
import { ErrorLine, Loaded, SectionHead } from "./bits";
import { PRIORITIES, type Character as CharacterT, type Prefs, type Priority } from "./types";
import { useLoad } from "./useLoad";

function CharacterForm({ api, initial }: { api: NexusApi; initial: CharacterT }) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { show, toast } = useToast();
  useEffect(() => setDraft(initial), [initial]);
  const set = (k: keyof CharacterT) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const { character } = await api.saveCharacter({
        name: draft.name.trim(),
        persona: draft.persona.trim(),
        voice: draft.voice.trim(),
      });
      setDraft(character);
      show("Character saved", "ok");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="nx-form"
      aria-label="Character"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label="Name">
        <Input value={draft.name} maxLength={40} required onChange={set("name")} />
      </Field>
      <Field label="Persona" hint="How it talks and behaves. Up to 2000 characters.">
        <textarea
          className="ui-input ui-input--area"
          value={draft.persona}
          maxLength={2000}
          rows={5}
          required
          onChange={set("persona")}
        />
      </Field>
      <Field label="Voice" hint="The text-to-speech voice id, e.g. bf_emma.">
        <Input
          value={draft.voice}
          maxLength={40}
          pattern="[A-Za-z0-9_.\-]{1,40}"
          required
          onChange={set("voice")}
        />
      </Field>
      <p className="nx-muted">
        Character id <span className="num">{draft.id}</span>
      </p>
      <div className="nx-actions">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save character"}
        </Button>
      </div>
      <ErrorLine error={error} />
      <Toast {...toast} />
    </form>
  );
}

function PrefsForm({ api, initial }: { api: NexusApi; initial: Prefs }) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { show, toast } = useToast();
  useEffect(() => setDraft(initial), [initial]);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const { prefs } = await api.savePrefs(draft);
      setDraft(prefs);
      show("Preferences saved", "ok");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="nx-form"
      aria-label="Preferences"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label="Notify from priority" hint="Notifications below this are not sent to the device.">
        <Select
          value={draft.notifyMinPriority}
          onChange={(e) => setDraft((d) => ({ ...d, notifyMinPriority: e.target.value as Priority }))}
        >
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p[0]!.toUpperCase() + p.slice(1)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Longest reply (sentences)" hint="1 to 8.">
        <Input
          type="number"
          inputMode="numeric"
          className="num"
          min={1}
          max={8}
          step={1}
          required
          value={draft.maxSentences}
          onChange={(e) => setDraft((d) => ({ ...d, maxSentences: Number(e.target.value) }))}
        />
      </Field>
      <label className="ui-switch">
        <input
          type="checkbox"
          role="switch"
          className="ui-switch__input"
          checked={draft.healthAlerts}
          onChange={(e) => setDraft((d) => ({ ...d, healthAlerts: e.target.checked }))}
        />
        <span className="ui-switch__label">Server health alerts on the device</span>
      </label>
      <div className="nx-actions">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save preferences"}
        </Button>
      </div>
      <ErrorLine error={error} />
      <Toast {...toast} />
    </form>
  );
}

export function Character({ api }: { api: NexusApi }) {
  const getCharacter = useCallback(() => api.character().then((r) => r.character), [api]);
  const getPrefs = useCallback(() => api.prefs().then((r) => r.prefs), [api]);
  const character = useLoad(getCharacter);
  const prefs = useLoad(getPrefs);
  return (
    <>
      <section className="nx-section" aria-labelledby="nx-character">
        <SectionHead id="nx-character" title="Character" />
        <Loaded load={character.load} what="the character" retry={character.reload}>
          {(c) => <CharacterForm api={api} initial={c} />}
        </Loaded>
      </section>
      <section className="nx-section" aria-labelledby="nx-prefs">
        <SectionHead id="nx-prefs" title="Preferences" />
        <Loaded load={prefs.load} what="preferences" retry={prefs.reload}>
          {(p) => <PrefsForm api={api} initial={p} />}
        </Loaded>
      </section>
    </>
  );
}
