import { useState } from "react";
import { Button, Field, Input } from "@/ui";

export interface NextStepFormProps {
  nextStep: string | null;
  nextDate: string | null;
  /** Saves; `null` clears a field. Resolves when saved. */
  onSave: (nextStep: string | null, nextDate: string | null) => Promise<void>;
}

/** A deal's next step: a short text and a date. Both are needed for the deal not to be flagged. */
export function NextStepForm({ nextStep, nextDate, onSave }: NextStepFormProps) {
  const [step, setStep] = useState(nextStep ?? "");
  const [date, setDate] = useState(nextDate ?? "");
  const [saving, setSaving] = useState(false);
  const changed = step.trim() !== (nextStep ?? "") || date !== (nextDate ?? "");
  const missing = !step.trim() || !date;

  return (
    <form
      className="cs-form"
      onSubmit={(e) => {
        e.preventDefault();
        setSaving(true);
        const done = () => setSaving(false);
        onSave(step.trim() || null, date || null).then(done, done);
      }}
    >
      <div className="cs-form__row">
        <Field
          label="Next step"
          className="cs-form__grow"
          {...(missing ? { hint: "Add a step and a date so it isn't flagged." } : {})}
        >
          <Input
            value={step}
            maxLength={300}
            onChange={(e) => setStep(e.target.value)}
            placeholder="Send the proposal"
          />
        </Field>
        <Field label="By" className="cs-form__narrow">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <div>
        <Button type="submit" variant="secondary" disabled={!changed || saving}>
          {saving ? "Saving…" : "Save next step"}
        </Button>
      </div>
    </form>
  );
}
