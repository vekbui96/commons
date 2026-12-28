import { EVERY_DAY, WEEKDAY_NAMES, WORKDAYS } from "./model";
import type { Weekday } from "./types";

export interface RepeatPickerProps {
  /** The days it repeats on; null = once. */
  value: Weekday[] | null;
  onChange: (value: Weekday[] | null) => void;
  /** The day to start with when choosing days. */
  weekday: Weekday;
  /** Leave out "Once" (a repeat being edited: ending it is its own button). */
  noOnce?: boolean;
  label: string;
}

/** Once, every day, weekdays, or chosen days. */
export function RepeatPicker({ value, onChange, weekday, noOnce = false, label }: RepeatPickerProps) {
  const key = value === null ? "once" : value.join();
  const options: { id: string; text: string; value: Weekday[] | null }[] = [
    ...(noOnce ? [] : [{ id: "once", text: "Once", value: null }]),
    { id: "all", text: "Every day", value: [...EVERY_DAY] },
    { id: "work", text: "Weekdays", value: [...WORKDAYS] },
  ];
  const preset = options.find((o) => (o.value === null ? "once" : o.value.join()) === key);
  const chosen = value ?? [];
  const toggle = (day: Weekday) => {
    const next = chosen.includes(day) ? chosen.filter((d) => d !== day) : [...chosen, day].sort();
    // At least one day stays on: none at all would be no repeat.
    if (next.length > 0) onChange(next);
  };

  return (
    <div className="td-repeat">
      <div className="ui-segmented ui-segmented--lg td-segments" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className="ui-segmented__option"
            aria-pressed={preset?.id === o.id}
            onClick={() => onChange(o.value)}
          >
            {o.text}
          </button>
        ))}
        <button
          type="button"
          className="ui-segmented__option"
          aria-pressed={!preset}
          onClick={() => preset && onChange([weekday])}
        >
          Some days
        </button>
      </div>
      {value !== null && (
        <div className="td-days" role="group" aria-label="Days it repeats on">
          {WEEKDAY_NAMES.map((name, i) => (
            <button
              key={name}
              type="button"
              className="ui-chip"
              aria-label={name}
              aria-pressed={chosen.includes(i + 1)}
              onClick={() => toggle(i + 1)}
            >
              {name[0]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
