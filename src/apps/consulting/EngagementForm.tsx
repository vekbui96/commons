import { useState } from "react";
import { Button, Field, Input } from "@/ui";
import { parseMoney } from "./model";
import type { Billing, EngagementInput } from "./types";

export interface EngagementFormProps {
  dealTitle: string;
  today: string;
  /** Resolves when saved. */
  onCreate: (input: Omit<EngagementInput, "dealId">) => Promise<void>;
  onCancel?: () => void;
}

/** Start an engagement on an active deal: hourly (rate) or fixed (total), start and optional end date. */
export function EngagementForm({ dealTitle, today, onCreate, onCancel }: EngagementFormProps) {
  const [title, setTitle] = useState(dealTitle);
  const [billing, setBilling] = useState<Billing>("hourly");
  const [amount, setAmount] = useState("");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState("");
  const [saving, setSaving] = useState(false);
  const cents = parseMoney(amount);
  const badAmount = amount.trim() !== "" && cents === null;
  const badEnd = end !== "" && end < start;
  const ready = cents !== null && start && !badEnd;

  return (
    <form
      className="cs-form"
      aria-label="Start an engagement"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready || cents === null) return;
        setSaving(true);
        const done = () => setSaving(false);
        onCreate({
          ...(title.trim() ? { title: title.trim() } : {}),
          billing,
          ...(billing === "hourly" ? { rateCents: cents } : { totalCents: cents }),
          startDate: start,
          ...(end ? { endDate: end } : {}),
        }).then(done, done);
      }}
    >
      <Field label="Title">
        <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="ui-segmented" role="group" aria-label="Billing">
        {(["hourly", "fixed"] as const).map((b) => (
          <button
            key={b}
            type="button"
            className="ui-segmented__option"
            aria-pressed={billing === b}
            onClick={() => setBilling(b)}
          >
            {b === "hourly" ? "Hourly" : "Fixed price"}
          </button>
        ))}
      </div>
      <div className="cs-form__row">
        <Field
          label={billing === "hourly" ? "Rate per hour (USD)" : "Total (USD)"}
          className="cs-form__narrow"
          {...(badAmount ? { error: "An amount like 120 or 4,500." } : {})}
        >
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Start" className="cs-form__narrow">
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field
          label="End (optional)"
          className="cs-form__narrow"
          {...(badEnd ? { error: "End can't be before start." } : {})}
        >
          <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      <div className="cs-actions">
        <Button type="submit" disabled={!ready || saving}>
          {saving ? "Saving…" : "Start engagement"}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
