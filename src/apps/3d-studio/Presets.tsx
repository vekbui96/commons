import { useState } from "react";
import { Button, Input } from "@/ui";
import { DEFAULT_LIMITS, sameValues } from "./model";
import type { ParamValues, Preset } from "./types";

export interface PresetsProps {
  presets: Preset[];
  /** The slider values now. */
  values: ParamValues;
  onSave: (name: string) => Promise<void> | void;
  onApply: (preset: Preset) => void;
  onDelete?: (preset: Preset) => void;
  disabled?: boolean;
  maxName?: number;
}

/** Named sets of slider values: save the current ones, apply one later. */
export function Presets({
  presets,
  values,
  onSave,
  onApply,
  onDelete,
  disabled = false,
  maxName = DEFAULT_LIMITS.presetName,
}: PresetsProps) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const clash = presets.some((p) => p.name.toLowerCase() === name.trim().toLowerCase());
  return (
    <div className="s3d-presets">
      {presets.length === 0 ? (
        <p className="s3d-muted">No presets yet.</p>
      ) : (
        <ul className="s3d-presets__list">
          {presets.map((p) => {
            const current = sameValues({ ...values, ...p.values }, values);
            return (
              <li key={p.id} className="s3d-preset">
                <span className="s3d-preset__name">
                  {p.name}
                  {current && <span className="s3d-muted"> · in use</span>}
                </span>
                <Button
                  variant="secondary"
                  className="s3d-small"
                  disabled={disabled || current}
                  onClick={() => onApply(p)}
                  aria-label={`Apply ${p.name}`}
                >
                  Apply
                </Button>
                {onDelete && (
                  <Button
                    variant="secondary"
                    className="s3d-small"
                    disabled={disabled}
                    onClick={() => onDelete(p)}
                    aria-label={`Delete ${p.name}`}
                  >
                    Delete
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="s3d-presets__save"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || clash) return;
          setSaving(true);
          try {
            await onSave(name.trim());
            setName("");
          } finally {
            setSaving(false);
          }
        }}
      >
        <label className="visually-hidden" htmlFor="s3d-preset-name">
          Preset name
        </label>
        <Input
          id="s3d-preset-name"
          placeholder="Name these settings"
          maxLength={maxName}
          value={name}
          disabled={disabled}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" variant="secondary" disabled={disabled || saving || !name.trim() || clash}>
          Save preset
        </Button>
      </form>
      {clash && <p className="s3d-muted">A preset already has that name.</p>}
    </div>
  );
}
