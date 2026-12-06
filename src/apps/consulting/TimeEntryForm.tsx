import { useState } from "react";
import { Button, Field, Input } from "@/ui";
import { parseHours } from "./model";

export interface TimeEntryFormProps {
  /** Today's local date, the default. */
  today: string;
  /** Sends whole minutes. Resolves when saved (the hours and note clear). */
  onAdd: (date: string, minutes: number, note: string) => Promise<void>;
}

/** Quick time entry: hours (1.5 or 1:30), a date, an optional note. */
export function TimeEntryForm({ today, onAdd }: TimeEntryFormProps) {
  const [text, setText] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const minutes = parseHours(text);
  const bad = text.trim() !== "" && minutes === null;

  return (
    <form
      className="cs-form"
      aria-label="Add time"
      onSubmit={(e) => {
        e.preventDefault();
        if (minutes === null || !date) return;
        setSaving(true);
        onAdd(date, minutes, note.trim()).then(
          () => {
            setText("");
            setNote("");
            setSaving(false);
          },
          () => setSaving(false),
        );
      }}
    >
      <div className="cs-form__row">
        <Field
          label="Hours"
          className="cs-form__narrow"
          {...(bad ? { error: "Hours like 1.5 or 1:30 (up to 24)." } : {})}
        >
          <Input
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="1.5"
          />
        </Field>
        <Field label="Date" className="cs-form__narrow">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Note (optional)" className="cs-form__grow">
          <Input value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <div>
        <Button type="submit" disabled={minutes === null || !date || saving}>
          {saving ? "Saving…" : "Add time"}
        </Button>
      </div>
    </form>
  );
}
