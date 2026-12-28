import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useLocation, useSearchParams } from "react-router";
import { API_BASE } from "@/api/client";
import { Button, NeedsApi } from "@/ui";
import { makeApi, type TodoApi } from "./api";
import { Bar, type Notice } from "./Bar";
import { Composer } from "./Composer";
import { addDays, dayInWords, dayName, isDay, localDay, longDate, shortDate, type Day } from "./dates";
import { BackIcon, ForwardIcon } from "./icons";
import {
  canRetry,
  errorText,
  firstDue,
  groups,
  isAdd,
  quote,
  reordered,
  schedule,
  splitRepeats,
  TimeoutError,
  type Op,
  type Row,
} from "./model";
import { ItemPanel, RepeatPanel, type EditForm } from "./Panels";
import { Repeating } from "./Repeating";
import { TodoRow, type RowProps } from "./Rows";
import { TodoStore, type Failure } from "./store";
import type { Item, Occurrence, Repeat, Weekday } from "./types";
import { Unsaved } from "./Unsaved";
import { readUnsaved, writeUnsaved } from "./unsavedStorage";
import { useToday } from "./useToday";
import "./todo.css";

const newId = () => crypto.randomUUID();
/** Focus and visibility often come together: one refresh is enough. */
const REFRESH_GAP_MS = 1500;
/** Left-over to-dos shown before "Show all". */
const LEFTOVER_SHOWN = 5;

export interface TodoProps {
  api: TodoApi;
  /** The device's clock (tests). */
  clock?: () => Date;
}

const systemClock = () => new Date();

export function Todo({ api, clock = systemClock }: TodoProps) {
  const today = useToday(clock);
  const [params, setParams] = useSearchParams();
  const navState: unknown = useLocation().state;
  const asked = params.get("day");
  // No day in the address = today, whatever day that has become.
  const day: Day = isDay(asked) ? asked : today;

  const [before] = useState(readUnsaved);
  const [store] = useState(
    () =>
      new TodoStore(
        api,
        before.adds.map((op): Failure => ({ op, error: new TimeoutError() })),
      ),
  );
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const [draft, setDraft] = useState(before.draft);
  const [forms, setForms] = useState<Readonly<Record<string, EditForm>>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [said, setSaid] = useState("");
  const [allLeftover, setAllLeftover] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => store.show(day, today), [store, day, today]);
  useEffect(() => () => store.stop(), [store]);
  useEffect(
    () => writeUnsaved({ draft: draft.trim() ? draft : "", adds: [...state.unsaved] }),
    [draft, state.unsaved],
  );

  const go = (to: Day) => {
    setNotice(null);
    setParams(to === today ? {} : { day: to }, { replace: true, state: navState });
  };
  const goToday = useRef(() => {});
  goToday.current = () => {
    setNotice(null);
    setParams({}, { replace: true, state: navState });
  };

  // Shown again: another device may have changed the list. After a night away, start on today.
  useEffect(() => {
    let last = 0;
    let hiddenOn: Day | null = null;
    const refresh = () => {
      if (document.visibilityState !== "visible") {
        hiddenOn = localDay(clock());
        return;
      }
      if (hiddenOn !== null && hiddenOn !== localDay(clock())) goToday.current();
      hiddenOn = null;
      if (Date.now() - last < REFRESH_GAP_MS) return;
      last = Date.now();
      void store.load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [clock, store]);

  const sheet = state.sheet?.day === day ? state.sheet : null;
  const { open, leftover, done } = useMemo(
    () => (sheet ? groups(sheet, state.settling) : { open: [], leftover: [], done: [] }),
    [sheet, state.settling],
  );
  const past = day < today;
  const openIds = open.flatMap((r) => (r.kind === "item" && !r.item.done ? [r.item.id] : []));
  const repeatById = useMemo(() => new Map((state.repeats ?? []).map((r) => [r.id, r])), [state.repeats]);

  // A row that leaves its group takes the keyboard focus with it: hand it to the next row.
  const order = [...open.map((r) => r.key), ...leftover.map((i) => i.id)];
  const leaving = useRef<{ key: string; order: string[] } | null>(null);
  const keepFocus = (key: string) => {
    if (document.getElementById(`td-${key}`)?.contains(document.activeElement))
      leaving.current = { key, order };
  };
  useLayoutEffect(() => {
    const from = leaving.current;
    if (!from || order.includes(from.key)) return;
    leaving.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    const at = from.order.indexOf(from.key);
    const near = [...from.order.slice(at + 1), ...from.order.slice(0, Math.max(at, 0)).reverse()];
    const next = near.find((k) => order.includes(k));
    const row = next === undefined ? null : document.getElementById(`td-${next}`);
    (row?.querySelector("input") ?? heading.current)?.focus();
  });

  // A trailing space makes a screen reader say the same words again.
  const announce = useCallback((text: string) => setSaid((old) => (old === text ? `${text} ` : text)), []);
  const tell = (text: string, undo?: () => void) => {
    setNotice({ text, undo });
    announce(undo ? `${text} Undo is at the bottom of the screen.` : text);
  };
  const closeForm = (key: string) => setForms(({ [key]: _closed, ...rest }) => rest);
  const patchForm = (key: string, patch: Partial<EditForm>) =>
    setForms((all) => (all[key] ? { ...all, [key]: { ...all[key], ...patch } } : all));
  /** Cancel or Esc: back to the row's pencil. */
  const closeEditor = (key: string) => {
    closeForm(key);
    requestAnimationFrame(() =>
      document.getElementById(`td-${key}`)?.querySelector<HTMLElement>(".td-iconbutton")?.focus(),
    );
  };
  const toggleForm = (key: string, from: Pick<EditForm, "text" | "day" | "weekdays">) =>
    forms[key] ? closeForm(key) : setForms((all) => ({ ...all, [key]: { ...from, repeatId: newId() } }));

  const add = (text: string, weekdays: Weekday[] | null) => {
    setNotice(null);
    setDraft("");
    store.run(
      weekdays
        ? { kind: "addRepeat", id: newId(), text, weekdays, day }
        : { kind: "add", id: newId(), text, day },
    );
    const first = weekdays ? firstDue(weekdays, day) : day;
    if (first === day) announce(`Added ${text}`);
    else tell(`Added. The first one is ${shortDate(first)}.`);
  };

  const tick = (row: Row, ticked: boolean) => {
    keepFocus(row.key);
    const isItem = row.kind === "item";
    const { text } = isItem ? row.item : row.repeat;
    if (isItem) store.run({ kind: "tick", id: row.key, text, done: ticked, today });
    else store.run({ kind: "tickRepeat", id: row.key, text, day, done: ticked });
    // A to-do counts as done on the day it was ticked, so it leaves another day's page: say where it went.
    if (isItem && ticked && day !== today) {
      tell("Done. You'll find it under today.", () =>
        store.run({ kind: "tick", id: row.key, text, done: false, today }),
      );
      return;
    }
    setNotice(null);
    announce(`${ticked ? "Done" : "Not done"}: ${text}`);
  };

  const move = (item: Item, to: Day) => {
    keepFocus(item.id);
    closeForm(item.id);
    store.run({ kind: "edit", id: item.id, day: to });
    tell(`Moved to ${dayInWords(to, today)}.`, () => store.run({ kind: "edit", id: item.id, day: item.day }));
  };

  const remove = (item: Item) => {
    const index = sheet?.items.findIndex((i) => i.id === item.id) ?? 0;
    closeForm(item.id);
    store.run({ kind: "delete", id: item.id, text: item.text });
    tell(`Deleted ${quote(item.text)}.`, () => store.run({ kind: "restore", item, index }));
  };

  const reorder = (item: Item, by: -1 | 1) => {
    const ids = reordered(openIds, item.id, by);
    if (!ids) return;
    store.run({ kind: "order", day, ids });
    announce(`Moved to ${ids.indexOf(item.id) + 1} of ${ids.length}`);
  };

  /** Runs a form's changes in turn. The form stays, with what was typed, until all are saved. */
  const saveForm = async (key: string, ops: Op[], message: string) => {
    keepFocus(key);
    patchForm(key, { saving: true, error: null });
    try {
      for (const op of ops) await store.save(op);
      closeForm(key);
      setNotice(null);
      announce(message);
    } catch (error) {
      patchForm(key, { saving: false, error: errorText(error) });
    }
  };

  const saveItem = (item: Item, form: EditForm, dirty: boolean) => {
    if (form.saving) return;
    const text = form.text.trim();
    if (!text) return patchForm(item.id, { error: "Write something first, or delete it." });
    if (!isDay(form.day)) return patchForm(item.id, { error: "Pick a day." });
    if (!dirty) return closeEditor(item.id);
    if (!form.weekdays) {
      const edit: Op = {
        kind: "edit",
        id: item.id,
        ...(text === item.text ? {} : { text }),
        ...(form.day === item.day ? {} : { day: form.day }),
      };
      const message = form.day === item.day ? "Saved" : `Moved to ${dayInWords(form.day, today)}`;
      return void saveForm(item.id, [edit], message);
    }
    // Turning it into a repeat: make the repeat first, so a failure halfway loses nothing.
    const { repeatId: id, weekdays, tried } = form;
    const make: Op = { kind: "addRepeat", id, text, weekdays, day: form.day > today ? form.day : today };
    const again: Op[] = tried ? [{ kind: "editRepeat", id, today, text, weekdays }] : [];
    patchForm(item.id, { tried: true });
    void saveForm(item.id, [make, ...again, { kind: "delete", id: item.id, text }], `${text} now repeats`);
  };

  const itemPanel = (item: Item, canOrder: boolean) => {
    const form = forms[item.id];
    if (!form) return null;
    const dirty = form.text.trim() !== item.text || form.day !== item.day || form.weekdays !== null;
    const at = openIds.indexOf(item.id);
    const tomorrow = addDays(today, 1);
    const moves = [
      { label: "Today", to: today },
      { label: "Tomorrow", to: tomorrow },
    ].filter((m) => !item.done && m.to !== item.day);
    return (
      <ItemPanel
        form={form}
        onForm={(patch) => patchForm(item.id, patch)}
        onSave={() => saveItem(item, form, dirty)}
        onClose={() => closeEditor(item.id)}
        dirty={dirty}
        text={item.text}
        day={item.day}
        done={item.done}
        today={today}
        order={
          canOrder && !item.done && openIds.length > 1
            ? { first: at === 0, last: at === openIds.length - 1, move: (by) => reorder(item, by) }
            : undefined
        }
        moves={moves.map(({ label, to }) => ({ label, go: () => move(item, to) }))}
        onDelete={() => remove(item)}
      />
    );
  };

  const deleteRepeat = (key: string, repeat: Repeat) => {
    closeForm(key);
    store.run({ kind: "deleteRepeat", id: repeat.id });
    tell(`Deleted ${quote(repeat.text)} from every day.`, () =>
      store.run({ kind: "restoreRepeat", id: repeat.id }),
    );
  };

  const editRepeat = (key: string, repeat: Repeat) =>
    toggleForm(key, { text: repeat.text, day: repeat.startDay, weekdays: repeat.weekdays });

  const repeatPanel = (key: string, repeat: Repeat) => {
    const form = forms[key];
    if (!form) return null;
    const { id } = repeat;
    const text = form.text.trim();
    const weekdays = form.weekdays ?? repeat.weekdays;
    const dirty = text !== repeat.text || weekdays.join() !== repeat.weekdays.join();
    const setEnd = (endDay: Day | null) => store.run({ kind: "editRepeat", id, today, endDay });
    const save = () => {
      if (form.saving) return;
      if (!text) return patchForm(key, { error: "Write something first, or stop it." });
      if (!dirty) return closeEditor(key);
      void saveForm(key, [{ kind: "editRepeat", id, today, text, weekdays }], "Saved");
    };
    const stop = () => {
      closeForm(key);
      // One that is already ticked today stays, as the last one.
      const tickedToday = day === today && sheet?.repeats.some((r) => r.repeatId === id && r.done);
      setEnd(tickedToday ? today : addDays(today, -1));
      tell(`Stopped repeating ${quote(repeat.text)}.`, () => setEnd(repeat.endDay));
    };
    const keepGoing = () => {
      closeForm(key);
      setEnd(null);
      tell(`${quote(repeat.text)} keeps repeating.`, () => setEnd(repeat.endDay));
    };
    return (
      <RepeatPanel
        form={form}
        onForm={(patch) => patchForm(key, patch)}
        onSave={save}
        onClose={() => closeEditor(key)}
        dirty={dirty}
        text={repeat.text}
        today={today}
        stopping={repeat.endDay !== null}
        // Not started yet: there is nothing to stop, only to delete.
        onStop={repeat.startDay > today ? undefined : stop}
        onKeepGoing={keepGoing}
        onDelete={() => deleteRepeat(key, repeat)}
      />
    );
  };

  const renderItem = (item: Item, canOrder: boolean, extra: Partial<RowProps> = {}) => (
    <TodoRow
      key={item.id}
      id={item.id}
      text={item.text}
      done={item.done}
      onTick={(ticked) => tick({ kind: "item", key: item.id, item }, ticked)}
      onEdit={() => toggleForm(item.id, { text: item.text, day: item.day, weekdays: null })}
      editing={forms[item.id] !== undefined}
      {...extra}
    >
      {itemPanel(item, canOrder)}
    </TodoRow>
  );

  const renderRepeat = (occurrence: Occurrence) => {
    const { repeatId: key } = occurrence;
    const repeat = repeatById.get(key);
    // Changes count from today on, so a past day only shows it.
    const editable = repeat !== undefined && !past && (repeat.endDay === null || repeat.endDay >= today);
    return (
      <TodoRow
        key={key}
        id={key}
        text={occurrence.text}
        done={occurrence.done}
        repeats={repeat ? schedule(repeat.weekdays) : "Repeats"}
        onTick={(ticked) => tick({ kind: "repeat", key, repeat: occurrence }, ticked)}
        onEdit={editable ? () => editRepeat(key, repeat) : undefined}
        editing={editable && forms[key] !== undefined}
      >
        {repeat && repeatPanel(key, repeat)}
      </TodoRow>
    );
  };

  const renderRow = (row: Row) =>
    row.kind === "item" ? renderItem(row.item, !past) : renderRepeat(row.repeat);

  const leftoverExtra = (item: Item): Partial<RowProps> => ({
    meta: `from ${shortDate(item.day)}`,
    actions: !item.done && (
      <span className="td-row__actions">
        <button
          type="button"
          className="ui-button ui-button--ghost"
          aria-label={`Do today: ${item.text}`}
          onClick={() => move(item, today)}
        >
          Do today
        </button>
        <button
          type="button"
          className="ui-button ui-button--ghost"
          aria-label={`Tomorrow: ${item.text}`}
          onClick={() => move(item, addDays(today, 1))}
        >
          Tomorrow
        </button>
      </span>
    ),
  });

  const failedAdds = state.failed.filter((f) => isAdd(f.op));
  const failedChanges = state.failed.filter((f) => !isAdd(f.op));
  const shownLeftover = allLeftover ? leftover : leftover.slice(0, LEFTOVER_SHOWN);
  const { running, ended } = splitRepeats(state.repeats ?? [], today);

  let empty: string | null = null;
  if (sheet && open.length === 0 && failedAdds.length === 0) {
    if (past) empty = done.length === 0 ? "Nothing was ticked off this day." : null;
    else if (done.length > 0) empty = day === today ? "That's everything for today." : null;
    else if (leftover.length > 0) empty = "Nothing planned for today yet. These are still open from before.";
    else
      empty = day === today ? "Nothing on your list yet. What's first?" : "Nothing planned for this day yet.";
  }

  return (
    <div className="td">
      <div className="td-day">
        <button
          type="button"
          className="td-iconbutton"
          aria-label="Previous day"
          onClick={() => go(addDays(day, -1))}
        >
          <BackIcon />
        </button>
        <div className="td-day__name">
          <h2 className="td-day__title" ref={heading} tabIndex={-1}>
            {dayName(day, today)}
          </h2>
          <p className="td-day__date">{longDate(day, today)}</p>
        </div>
        <button
          type="button"
          className="td-iconbutton"
          aria-label="Next day"
          onClick={() => go(addDays(day, 1))}
        >
          <ForwardIcon />
        </button>
      </div>
      {day !== today && (
        <Button variant="secondary" className="td-back" onClick={() => go(today)}>
          Back to today
        </Button>
      )}
      {/* Out of the grid, so they add no gaps. */}
      <p className="visually-hidden" role="status">{`${dayName(day, today)}, ${longDate(day, today)}`}</p>
      <p className="visually-hidden" role="status">
        {said}
      </p>

      {!past && (
        <Composer day={day} when={dayInWords(day, today)} draft={draft} onDraft={setDraft} onAdd={add} />
      )}

      <Unsaved
        failed={failedAdds}
        day={day}
        today={today}
        onRetry={() => store.retry(failedAdds)}
        onDiscard={(failure) => store.discard([failure])}
      />

      {state.loadError !== null && state.failed.length === 0 && (
        <div className="ui-notice ui-notice--warn" role="alert">
          <p className="td-strong">
            {sheet ? "This list may be out of date." : "Couldn't load your to-dos."}
          </p>
          <p className="ui-notice__text">{errorText(state.loadError)}</p>
          <Button variant="secondary" onClick={() => void store.load()} disabled={state.loading}>
            {state.loading ? "Trying…" : "Try again"}
          </Button>
        </div>
      )}

      {!sheet && state.loadError === null && (
        <div className="td-loading" role="status">
          <span className="visually-hidden">Loading your to-dos…</span>
          <span className="ui-skeleton td-loading__line" />
          <span className="ui-skeleton td-loading__line" />
          <span className="ui-skeleton td-loading__line" />
        </div>
      )}

      {empty && <p className="td-empty">{empty}</p>}

      {!past && open.length > 0 && (
        <ul className="td-list" aria-label="To do">
          {open.map(renderRow)}
        </ul>
      )}

      {leftover.length > 0 && (
        <section className="td-group" aria-labelledby="td-leftover">
          <h3 className="td-group__title" id="td-leftover">
            Left over <span className="num td-muted">{leftover.length}</span>
          </h3>
          <ul className="td-list">
            {shownLeftover.map((item) => renderItem(item, false, leftoverExtra(item)))}
          </ul>
          {shownLeftover.length < leftover.length && (
            <Button variant="secondary" onClick={() => setAllLeftover(true)}>
              Show all {leftover.length}
            </Button>
          )}
        </section>
      )}

      {done.length > 0 && (
        <section className="td-group td-done" aria-labelledby="td-done">
          <h3 className="td-group__title" id="td-done">
            Done <span className="num td-muted">{done.length}</span>
          </h3>
          <ul className="td-list">{done.map(renderRow)}</ul>
        </section>
      )}

      {past && open.length > 0 && (
        <section className="td-group" aria-labelledby="td-notdone">
          <h3 className="td-group__title" id="td-notdone">
            Not done <span className="num td-muted">{open.length}</span>
          </h3>
          <ul className="td-list">{open.map(renderRow)}</ul>
        </section>
      )}

      {sheet && running.length + ended.length > 0 && (
        <Repeating
          running={running}
          ended={ended}
          today={today}
          isOpen={(id) => forms[`all-${id}`] !== undefined}
          onEdit={(repeat) => editRepeat(`all-${repeat.id}`, repeat)}
          onDelete={(repeat) => deleteRepeat(`all-${repeat.id}`, repeat)}
          panel={(repeat) => repeatPanel(`all-${repeat.id}`, repeat)}
        />
      )}

      <Bar
        failed={failedChanges}
        today={today}
        notice={notice}
        onRetry={() => {
          const again = failedChanges.filter((f) => canRetry(f.error));
          store.discard(failedChanges);
          store.retry(again);
        }}
        onDiscard={() => store.discard(failedChanges)}
        onUndo={() => {
          notice?.undo?.();
          setNotice(null);
          announce("Undone");
          heading.current?.focus({ preventScroll: true });
        }}
        onDismiss={() => setNotice(null)}
      />
    </div>
  );
}

export default function App() {
  const api = useMemo(() => makeApi(API_BASE), []);
  return (
    <NeedsApi>
      <Todo api={api} />
    </NeedsApi>
  );
}
