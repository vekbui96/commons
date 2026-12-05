import { useEffect, useState } from "react";
import { Button, Input, Select } from "@/ui";
import { clampParam, hasRange, paramDefaults, paramLabel, paramUnit, sameValues, sliderStep } from "./model";
import type { Param, ParamValue, ParamValues } from "./types";

export interface ParamSlidersProps {
  params: Param[];
  values: ParamValues;
  onChange: (values: ParamValues) => void;
  /** A line under the heading: "Re-rendering…", "Version 3 didn't render: …". */
  status?: string | null;
  disabled?: boolean;
}

function NumberControl({
  p,
  value,
  onChange,
  disabled,
}: {
  p: Param;
  value: number;
  onChange: (v: number) => void;
  disabled: boolean;
}) {
  const id = `s3d-p-${p.name}`;
  const label = paramLabel(p);
  const unit = paramUnit(p);
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text.replace(",", "."));
    if (Number.isFinite(n) && text.trim() !== "") {
      const next = clampParam(p, n);
      setText(String(next));
      if (next !== value) onChange(next);
    } else setText(String(value));
  };
  const ranged = hasRange(p);
  return (
    <li className="s3d-param">
      <label className="s3d-param__label" htmlFor={ranged ? id : `${id}-n`}>
        {label}
      </label>
      {ranged && (
        <input
          id={id}
          type="range"
          className="s3d-param__range"
          min={p.min}
          max={p.max}
          step={sliderStep(p)}
          value={value}
          disabled={disabled}
          aria-valuetext={`${value}${unit ? ` ${unit}` : ""}`}
          onChange={(e) => onChange(clampParam(p, Number(e.target.value)))}
        />
      )}
      <span className="s3d-param__box">
        <input
          id={`${id}-n`}
          className="ui-input num s3d-param__number"
          inputMode="decimal"
          autoComplete="off"
          aria-label={ranged ? `${label}${unit ? ` in ${unit}` : ""}` : undefined}
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
        {unit && <span className="s3d-param__unit">{unit}</span>}
      </span>
      {ranged && (
        <span className="s3d-param__range-note num" aria-hidden="true">
          {p.min}–{p.max}
        </span>
      )}
    </li>
  );
}

/** Groups in script order ("Size", "Holes"), ungrouped first. */
function groups(params: Param[]): [string | null, Param[]][] {
  const out: [string | null, Param[]][] = [];
  for (const p of params) {
    const last = out.at(-1);
    if (last && last[0] === p.group) last[1].push(p);
    else out.push([p.group, [p]]);
  }
  return out;
}

/**
 * Controls generated from the script's parameter schema: a slider (with a
 * number box) for each ranged number, a checkbox for each on/off setting, a
 * menu for choices, a text box for text.
 */
export function ParamSliders({
  params,
  values,
  onChange,
  status = null,
  disabled = false,
}: ParamSlidersProps) {
  const defaults = paramDefaults(params);
  const set = (name: string, v: ParamValue) => onChange({ ...values, [name]: v });
  if (params.length === 0) return <p className="s3d-muted">This model has no settings to adjust.</p>;

  const control = (p: Param) => {
    const v = values[p.name] ?? p.default;
    const label = paramLabel(p);
    if (p.type === "boolean")
      return (
        <li key={p.name} className="s3d-param s3d-param--bool">
          <label className="s3d-check">
            <input
              type="checkbox"
              checked={v === true}
              disabled={disabled}
              onChange={(e) => set(p.name, e.target.checked)}
            />
            {label}
          </label>
        </li>
      );
    if (p.type === "choice")
      return (
        <li key={p.name} className="s3d-param">
          <label className="s3d-param__label" htmlFor={`s3d-p-${p.name}`}>
            {label}
          </label>
          <Select
            id={`s3d-p-${p.name}`}
            value={String(v)}
            disabled={disabled}
            onChange={(e) => {
              const opt = (p.options ?? []).find((o) => String(o.value) === e.target.value);
              if (opt) set(p.name, opt.value);
            }}
          >
            {(p.options ?? []).map((o) => (
              <option key={String(o.value)} value={String(o.value)}>
                {o.label}
              </option>
            ))}
          </Select>
        </li>
      );
    if (p.type === "string")
      return (
        <li key={p.name} className="s3d-param">
          <label className="s3d-param__label" htmlFor={`s3d-p-${p.name}`}>
            {label}
          </label>
          <Input
            id={`s3d-p-${p.name}`}
            value={String(v)}
            disabled={disabled}
            maxLength={200}
            onChange={(e) => set(p.name, e.target.value)}
          />
        </li>
      );
    return (
      <NumberControl
        key={p.name}
        p={p}
        value={typeof v === "number" ? v : Number(p.default)}
        disabled={disabled}
        onChange={(n) => set(p.name, n)}
      />
    );
  };

  return (
    <div className="s3d-params">
      <p className="s3d-params__status" role="status" aria-live="polite">
        {status ?? "Changes re-render the model. No AI involved."}
      </p>
      {groups(params).map(([group, list], i) =>
        group ? (
          <fieldset key={`${group}-${i}`} className="s3d-params__group">
            <legend>{group}</legend>
            <ul className="s3d-params__list">{list.map(control)}</ul>
          </fieldset>
        ) : (
          <ul key={`none-${i}`} className="s3d-params__list">
            {list.map(control)}
          </ul>
        ),
      )}
      <Button
        variant="secondary"
        disabled={disabled || sameValues(values, defaults)}
        onClick={() => onChange(defaults)}
      >
        Back to the model’s defaults
      </Button>
    </div>
  );
}
