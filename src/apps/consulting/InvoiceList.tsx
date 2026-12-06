import { useState } from "react";
import { Button, Field, Input } from "@/ui";
import { money, parseMoney, shortDate } from "./model";
import type { Invoice } from "./types";

export interface NewInvoice {
  number: string;
  issuedDate: string;
  amountCents: number;
  paidDate: string | null;
}

export interface InvoiceListProps {
  invoices: Invoice[];
  today: string;
  /** Records an invoice sent from the real invoicing tool. Resolves when saved. */
  onAdd: (invoice: NewInvoice) => Promise<void>;
  onMarkPaid: (invoice: Invoice, paidDate: string | null) => void;
  onDelete: (invoice: Invoice) => void;
}

/**
 * Invoices are only tracked here (they are sent from a real invoicing tool):
 * number, issued date, amount, paid date.
 */
export function InvoiceList({ invoices, today, onAdd, onMarkPaid, onDelete }: InvoiceListProps) {
  const [number, setNumber] = useState("");
  const [issued, setIssued] = useState(today);
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState("");
  const [saving, setSaving] = useState(false);
  const cents = parseMoney(amount);
  const badAmount = amount.trim() !== "" && cents === null;
  const badPaid = paid !== "" && paid < issued;
  const ready = number.trim() && issued && cents !== null && !badPaid;

  return (
    <div className="cs-invoices">
      {invoices.length === 0 ? (
        <p className="cs-muted">No invoices recorded.</p>
      ) : (
        <ul className="cs-rows" aria-label="Invoices">
          {invoices.map((iv) => (
            <li key={iv.id} className="cs-rows__item">
              <span className="cs-rows__main">
                <span className="num">{iv.number}</span>
                <span className="num cs-muted">issued {shortDate(iv.issuedDate, today)}</span>
              </span>
              <span className="num cs-rows__amount">{money(iv.amountCents)}</span>
              <span className="cs-rows__state">
                {iv.paidDate ? (
                  <span className="ui-badge ui-badge--sm ui-badge--ok">
                    Paid {shortDate(iv.paidDate, today)}
                  </span>
                ) : (
                  <span className="ui-badge ui-badge--sm ui-badge--warn">Unpaid</span>
                )}
              </span>
              <span className="cs-rows__actions">
                {iv.paidDate ? (
                  <button type="button" className="cs-link" onClick={() => onMarkPaid(iv, null)}>
                    Mark unpaid<span className="visually-hidden"> {iv.number}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="cs-link"
                    onClick={() => onMarkPaid(iv, today < iv.issuedDate ? iv.issuedDate : today)}
                  >
                    Paid today<span className="visually-hidden"> {iv.number}</span>
                  </button>
                )}
                <button type="button" className="cs-link" onClick={() => onDelete(iv)}>
                  Delete<span className="visually-hidden"> {iv.number}</span>
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="cs-form"
        aria-label="Record an invoice"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready || cents === null) return;
          setSaving(true);
          onAdd({
            number: number.trim(),
            issuedDate: issued,
            amountCents: cents,
            paidDate: paid || null,
          }).then(
            () => {
              setNumber("");
              setAmount("");
              setPaid("");
              setSaving(false);
            },
            () => setSaving(false),
          );
        }}
      >
        <div className="cs-form__row">
          <Field label="Invoice number" className="cs-form__narrow">
            <Input value={number} maxLength={60} onChange={(e) => setNumber(e.target.value)} />
          </Field>
          <Field
            label="Amount (USD)"
            className="cs-form__narrow"
            {...(badAmount ? { error: "An amount like 1200 or 1,200.50." } : {})}
          >
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Issued" className="cs-form__narrow">
            <Input type="date" value={issued} onChange={(e) => setIssued(e.target.value)} />
          </Field>
          <Field
            label="Paid (optional)"
            className="cs-form__narrow"
            {...(badPaid ? { error: "Paid can't be before issued." } : {})}
          >
            <Input type="date" value={paid} onChange={(e) => setPaid(e.target.value)} />
          </Field>
        </div>
        <div>
          <Button type="submit" variant="secondary" disabled={!ready || saving}>
            {saving ? "Saving…" : "Record invoice"}
          </Button>
        </div>
      </form>
    </div>
  );
}
