import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Input } from "@/ui";
import { shortDate, type Day } from "./dates";
import { RepeatIcon } from "./icons";
import { firstDue, schedule, scheduleInWords, TEXT_MAX, weekdayOf } from "./model";
import { RepeatPicker } from "./RepeatPicker";
import type { Weekday } from "./types";

export interface ComposerProps {
  day: Day;
  /** "today", "tomorrow", "Fri 25 Dec". */
  when: string;
  draft: string;
  onDraft: (text: string) => void;
  onAdd: (text: string, weekdays: Weekday[] | null) => void;
}

/** One text box: Enter adds and the box keeps the focus for the next one. */
export function Composer({ day, when, draft, onDraft, onAdd }: ComposerProps) {
  const [open, setOpen] = useState(false);
  const [weekdays, setWeekdays] = useState<Weekday[] | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // With a keyboard at hand, typing can start at once. On a phone it would only pop up over the list.
  useEffect(() => {
    if (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches)
      input.current?.focus({ preventScroll: true });
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    input.current?.focus();
    const text = draft.trim();
    if (!text) return;
    onAdd(text, weekdays);
    // Back to a plain one, so the next to-do isn't repeated by accident.
    setWeekdays(null);
    setOpen(false);
  };

  const first = weekdays && firstDue(weekdays, day);

  return (
    <form className="td-composer" onSubmit={submit}>
      <div className="td-composer__row">
        <Input
          ref={input}
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          aria-label={`Add a to-do for ${when}`}
          placeholder="Add a to-do"
          maxLength={TEXT_MAX}
          autoComplete="off"
          enterKeyHint="enter"
        />
        <button
          type="button"
          className="ui-chip td-composer__repeat"
          aria-label={weekdays ? `Repeat: ${schedule(weekdays)}` : "Repeat"}
          aria-expanded={open}
          aria-pressed={weekdays !== null}
          onClick={() => setOpen(!open)}
        >
          <RepeatIcon />
        </button>
        {/* Keeps the phone's keyboard up: the box never loses the focus. */}
        <Button type="submit" onMouseDown={(e) => e.preventDefault()}>
          Add
        </Button>
      </div>
      {open && (
        <RepeatPicker label="How often" value={weekdays} onChange={setWeekdays} weekday={weekdayOf(day)} />
      )}
      {weekdays && (
        <p className="td-hint">
          Repeats {scheduleInWords(weekdays)}
          {first !== day && first !== null && `. The first one is ${shortDate(first)}`}.
        </p>
      )}
    </form>
  );
}
