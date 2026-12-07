import { useState } from "react";
import { Button, Field, Input, Select } from "@/ui";
import { parseMoney, STAGE_LABEL } from "./model";
import { CREATE_STAGES, type Client, type CreateStage, type DealInput } from "./types";

export interface DealFormProps {
  clients: Pick<Client, "id" | "name">[];
  /** Fixes the client (on a client's page). */
  clientId?: string;
  /** Resolves when saved. */
  onSave: (input: DealInput) => Promise<void>;
  onCancel: () => void;
}

/** A new deal: client, title, value (optional), starting stage, next step and date. */
export function DealForm({ clients, clientId, onSave, onCancel }: DealFormProps) {
  const [client, setClient] = useState(clientId ?? clients[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("");
  const [stage, setStage] = useState<CreateStage>("lead");
  const [nextStep, setNextStep] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [saving, setSaving] = useState(false);
  const cents = value.trim() ? parseMoney(value) : null;
  const badValue = value.trim() !== "" && cents === null;
  const ready = client && title.trim() && !badValue;

  if (clients.length === 0 && !clientId)
    return <p className="cs-muted">Add a client first; every deal belongs to one.</p>;

  return (
    <form
      className="cs-form"
      aria-label="New deal"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        setSaving(true);
        const done = () => setSaving(false);
        onSave({
          clientId: client,
          title: title.trim(),
          stage,
          ...(cents !== null ? { valueCents: cents } : {}),
          ...(nextStep.trim() ? { nextStep: nextStep.trim() } : {}),
          ...(nextDate ? { nextDate } : {}),
        }).then(done, done);
      }}
    >
      {!clientId && (
        <Field label="Client">
          <Select value={client} onChange={(e) => setClient(e.target.value)}>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="What is it">
        <Input
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New website"
        />
      </Field>
      <div className="cs-form__row">
        <Field
          label="Value (USD, optional)"
          className="cs-form__narrow"
          {...(badValue ? { error: "An amount like 4,500." } : {})}
        >
          <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Stage" className="cs-form__narrow">
          <Select value={stage} onChange={(e) => setStage(e.target.value as CreateStage)}>
            {CREATE_STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="cs-form__row">
        <Field label="Next step" className="cs-form__grow">
          <Input value={nextStep} maxLength={300} onChange={(e) => setNextStep(e.target.value)} />
        </Field>
        <Field label="By" className="cs-form__narrow">
          <Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
        </Field>
      </div>
      <div className="cs-actions">
        <Button type="submit" disabled={!ready || saving}>
          {saving ? "Saving…" : "Add deal"}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
