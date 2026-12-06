import { useState } from "react";
import { Button, Field, Input } from "@/ui";
import type { Client, ClientInput } from "./types";

export interface ClientFormProps {
  /** Editing an existing client; omitted for a new one. */
  client?: Client;
  /** Resolves when saved. Empty optional fields go as null. */
  onSave: (input: ClientInput) => Promise<void>;
  onCancel: () => void;
}

const FIELDS = [
  ["company", "Company"],
  ["source", "How they found you"],
  ["email", "Email"],
  ["phone", "Phone"],
] as const;

/** A client's details: name, company, how they found Ve, contact details. */
export function ClientForm({ client, onSave, onCancel }: ClientFormProps) {
  const [name, setName] = useState(client?.name ?? "");
  const [values, setValues] = useState<Record<string, string>>({
    company: client?.company ?? "",
    source: client?.source ?? "",
    email: client?.email ?? "",
    phone: client?.phone ?? "",
    contact: client?.contact ?? "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));
  const opt = (k: string) => values[k]?.trim() || null;

  return (
    <form
      className="cs-form"
      aria-label={client ? "Edit client" : "New client"}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setSaving(true);
        const done = () => setSaving(false);
        onSave({
          name: name.trim(),
          company: opt("company"),
          source: opt("source"),
          email: opt("email"),
          phone: opt("phone"),
          contact: opt("contact"),
        }).then(done, done);
      }}
    >
      <Field label="Name">
        <Input value={name} maxLength={200} required onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="cs-form__grid">
        {FIELDS.map(([k, label]) => (
          <Field key={k} label={label}>
            <Input
              value={values[k]}
              maxLength={200}
              type={k === "email" ? "email" : k === "phone" ? "tel" : "text"}
              onChange={(e) => set(k, e.target.value)}
            />
          </Field>
        ))}
      </div>
      <Field label="Other contact details">
        <Input value={values.contact} maxLength={2000} onChange={(e) => set("contact", e.target.value)} />
      </Field>
      <div className="cs-actions">
        <Button type="submit" disabled={!name.trim() || saving}>
          {saving ? "Saving…" : client ? "Save client" : "Add client"}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
