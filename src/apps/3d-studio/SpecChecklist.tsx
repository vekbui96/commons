import { useRef, useState } from "react";
import { Button } from "@/ui";
import {
  SOURCE_LABEL,
  UNIT_LABEL,
  confirmMeasurement,
  editMeasurement,
  effectiveSource,
  measureKey,
  specCounts,
} from "./model";
import type { MeasureSource, Measurement, Spec, SpecItem } from "./types";

export interface SpecChecklistProps {
  spec: Spec;
  onChange: (spec: Spec) => void;
  /** Continue to modelling. Refused (with a warning) while a measurement is missing. */
  onContinue?: () => void;
  /** Keep the edits without starting (PUT /spec). */
  onSave?: () => void;
  busy?: boolean;
  /** A line from the parent ("Saved"), shown by the buttons. */
  note?: string | null;
}

const MARK: Record<MeasureSource, string> = {
  "from-sketch": "✓",
  "from-user": "✓",
  estimated: "≈",
  missing: "?",
};

export function SourceBadge({ source }: { source: MeasureSource }) {
  return (
    <span className="s3d-badge" data-source={source}>
      <span aria-hidden="true">{MARK[source]}</span>
      {SOURCE_LABEL[source]}
    </span>
  );
}

function MeasureRow({
  m,
  inputId,
  onChange,
}: {
  m: Measurement;
  inputId: string;
  onChange: (m: Measurement) => void;
}) {
  const source = effectiveSource(m);
  const [text, setText] = useState(m.value === null ? "" : String(m.value));
  const [bad, setBad] = useState(false);
  const unit = UNIT_LABEL[m.unit];
  return (
    <li className="s3d-measure" data-source={source}>
      <label className="s3d-measure__label" htmlFor={inputId}>
        {m.label}
        {m.part && <span className="s3d-measure__part"> · {m.part}</span>}
      </label>
      <span className="s3d-measure__value">
        <input
          id={inputId}
          className="ui-input num s3d-measure__input"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder="?"
          aria-invalid={bad || source === "missing" || undefined}
          aria-describedby={`${inputId}-src`}
          onChange={(e) => {
            setText(e.target.value);
            const next = editMeasurement(m, e.target.value);
            const nonsense =
              next === m &&
              e.target.value.trim() !== "" &&
              Number.isNaN(Number(e.target.value.replace(",", ".")));
            setBad(nonsense);
            if (next !== m) onChange(next);
          }}
        />
        {unit && <span className="s3d-measure__unit">{unit}</span>}
      </span>
      <span id={`${inputId}-src`} className="s3d-measure__source">
        <SourceBadge source={source} />
        {source === "estimated" && (
          <Button variant="secondary" className="s3d-small" onClick={() => onChange(confirmMeasurement(m))}>
            Looks right
          </Button>
        )}
      </span>
      {bad && <span className="s3d-measure__error">Type a number.</span>}
      {m.notes && <span className="s3d-measure__note">{m.notes}</span>}
    </li>
  );
}

function Items({ id, title, items }: { id: string; title: string; items: SpecItem[] }) {
  return (
    <section aria-labelledby={id}>
      <h4 id={id}>{title}</h4>
      {items.length ? (
        <ul className="s3d-plain">
          {items.map((it, i) => (
            <li key={`${i}-${it.name}`}>
              {it.name}
              {it.notes && <span className="s3d-muted"> · {it.notes}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="s3d-muted">None found.</p>
      )}
    </section>
  );
}

/**
 * The checklist read from the picture: parts, features and measurements. Each
 * measurement shows where it came from and can be edited in place; missing and
 * estimated ones stand out. Continue is refused while any is missing.
 */
export function SpecChecklist({
  spec,
  onChange,
  onContinue,
  onSave,
  busy = false,
  note = null,
}: SpecChecklistProps) {
  const counts = specCounts(spec);
  const [warned, setWarned] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const setMeasure = (index: number, next: Measurement) =>
    onChange({ ...spec, measurements: spec.measurements.map((m, i) => (i === index ? next : m)) });
  const firstMissing = spec.measurements.findIndex((m) => effectiveSource(m) === "missing");

  return (
    <div className="s3d-spec">
      {spec.summary && <p className="s3d-spec__lead">{spec.summary}</p>}
      <p className="s3d-spec__summary">
        <span className="num">{spec.measurements.length}</span> measurements:{" "}
        <span className="num">{counts.known}</span> known, <span className="num">{counts.estimated}</span>{" "}
        estimated, <span className="num">{counts.missing}</span> missing.
      </p>
      {spec.questions.length > 0 && (
        <section className="s3d-questions" aria-labelledby="s3d-questions">
          <h4 id="s3d-questions">Questions from the reader</h4>
          <ul className="s3d-plain">
            {spec.questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
          <p className="s3d-muted">Answer them by fixing the values below, or ask in a change later.</p>
        </section>
      )}
      <div className="s3d-spec__lists">
        <Items id="s3d-parts" title="Parts" items={spec.parts} />
        <Items id="s3d-features" title="Features" items={spec.features} />
      </div>
      <section aria-labelledby="s3d-measures">
        <h4 id="s3d-measures">Measurements</h4>
        {spec.measurements.length === 0 ? (
          <p className="s3d-muted">None found. The model will work from the description.</p>
        ) : (
          <ul className="s3d-measures" ref={listRef}>
            {spec.measurements.map((m, i) => (
              <MeasureRow
                key={measureKey(m, i)}
                m={m}
                inputId={`s3d-m-${measureKey(m, i)}`}
                onChange={(next) => setMeasure(i, next)}
              />
            ))}
          </ul>
        )}
      </section>
      {(onContinue || onSave) && (
        <div className="s3d-spec__next">
          {warned && counts.missing > 0 && (
            <p className="s3d-warn" role="alert">
              {counts.missing === 1 ? "1 measurement is" : `${counts.missing} measurements are`} still
              missing. Fill {counts.missing === 1 ? "it" : "them"} in to continue; a rough guess is fine.
            </p>
          )}
          <div className="s3d-actions">
            {onContinue && (
              <Button
                disabled={busy}
                onClick={() => {
                  if (counts.missing > 0) {
                    setWarned(true);
                    const el = listRef.current?.querySelectorAll("input")[firstMissing];
                    el?.focus();
                    return;
                  }
                  onContinue();
                }}
              >
                Make the model
              </Button>
            )}
            {onSave && (
              <Button variant="secondary" disabled={busy} onClick={onSave}>
                Save for later
              </Button>
            )}
          </div>
          {note && (
            <p className="s3d-muted" role="status">
              {note}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
