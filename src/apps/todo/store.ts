/**
 * The list's state: what the server last sent, and the changes made since. A change shows at once
 * (model.ts `applyOp`) and is sent in order, one at a time. When all have been saved the day is
 * fetched again and they are dropped. One that fails is taken back and kept in `failed` until it
 * is retried or discarded, so nothing goes wrong unseen.
 */
import type { TodoApi } from "./api";
import type { Day } from "./dates";
import {
  applyOp,
  isAdd,
  isOffline,
  sheetOf,
  subjectOf,
  TimeoutError,
  type AddOp,
  type Op,
  type Sheet,
} from "./model";
import type { DayView, Repeat } from "./types";

export const REQUEST_TIMEOUT_MS = 10_000;
/** How long a ticked one keeps its place after the last tick. */
export const SETTLE_MS = 700;

export interface Failure {
  op: Op;
  error: unknown;
}

export interface TodoState {
  /** The viewed day with every change on it; null until it has loaded. */
  sheet: Sheet | null;
  repeats: Repeat[] | null;
  failed: readonly Failure[];
  /** New to-dos the server hasn't confirmed: on their way, or failed. */
  unsaved: readonly AddOp[];
  settling: ReadonlySet<string>;
  loading: boolean;
  loadError: unknown;
}

interface Queued {
  op: Op;
  /** Set for changes made in an open form: the form shows the error, not `failed`. */
  settle?: { resolve: () => void; reject: (error: unknown) => void };
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError()), REQUEST_TIMEOUT_MS);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export function sendOp(api: TodoApi, op: Op): Promise<unknown> {
  switch (op.kind) {
    case "add":
      return api.addItem({ id: op.id, text: op.text, day: op.day });
    case "tick":
      return api.patchItem(op.id, op.done ? { done: true, today: op.today } : { done: false });
    case "edit":
      return api.patchItem(op.id, {
        ...(op.text === undefined ? {} : { text: op.text }),
        ...(op.day === undefined ? {} : { day: op.day }),
      });
    case "delete":
      return api.deleteItem(op.id);
    case "restore":
      return api.restoreItem(op.item.id);
    case "order":
      return api.order(op.day, op.ids);
    case "addRepeat":
      return api.addRepeat({ id: op.id, text: op.text, weekdays: op.weekdays, startDay: op.day });
    case "tickRepeat":
      return api.tickRepeat(op.id, op.day, op.done);
    case "editRepeat": {
      const { text, weekdays, endDay } = op;
      return api.patchRepeat(op.id, op.today, {
        ...(text === undefined ? {} : { text }),
        ...(weekdays === undefined ? {} : { weekdays }),
        ...(endDay === undefined ? {} : { endDay }),
      });
    }
    case "deleteRepeat":
      return api.deleteRepeat(op.id);
    case "restoreRepeat":
      return api.restoreRepeat(op.id);
  }
}

export class TodoStore {
  private view: DayView | null = null;
  private repeats: Repeat[] | null = null;
  /** Shown but maybe not in `view` yet: waiting, on their way, or saved since the last load. */
  private shown: Op[] = [];
  private queue: Queued[] = [];
  private active: Queued | null = null;
  private sending = false;
  private failed: Failure[] = [];
  private settling: ReadonlySet<string> = new Set();
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private current: { day: Day; today: Day } | null = null;
  private loads = 0;
  /** Goes up with every change, so an answer that was already on its way is not taken for the latest. */
  private changes = 0;
  private loading = false;
  private loadError: unknown = null;
  private listeners = new Set<() => void>();
  private state: TodoState = this.derive();

  constructor(
    private readonly api: TodoApi,
    failed: readonly Failure[] = [],
  ) {
    this.failed = [...failed];
    this.state = this.derive();
  }

  getState = (): TodoState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private derive(): TodoState {
    return {
      sheet: this.view && this.shown.reduce(applyOp, sheetOf(this.view)),
      repeats: this.repeats,
      failed: this.failed,
      unsaved: [...this.failed, ...(this.active ? [this.active] : []), ...this.queue]
        .map((entry) => entry.op)
        .filter(isAdd),
      settling: this.settling,
      loading: this.loading,
      loadError: this.loadError,
    };
  }

  private emit(): void {
    this.state = this.derive();
    this.listeners.forEach((l) => l());
  }

  /** Opens a day. */
  show(day: Day, today: Day): void {
    if (this.current?.day === day && this.current.today === today) return;
    this.current = { day, today };
    this.view = null;
    this.settleNow(false);
    void this.load();
  }

  /** Fetches the day again, quietly when it is already on the page. */
  async load(): Promise<void> {
    if (!this.current || this.sending || this.settling.size > 0) return;
    const { day, today } = this.current;
    const load = ++this.loads;
    const changes = this.changes;
    this.loading = true;
    this.emit();
    try {
      const [view, repeats] = await withTimeout(Promise.all([this.api.day(day, today), this.api.repeats()]));
      if (load !== this.loads) return;
      this.loading = false;
      if (changes === this.changes) {
        this.view = view;
        this.repeats = repeats;
        this.shown = [];
        this.loadError = null;
        // One that got through after we stopped waiting for its answer.
        const known = new Set([...sheetOf(view).items, ...repeats].map((x) => x.id));
        this.failed = this.failed.filter(({ op }) => !(isAdd(op) && known.has(op.id)));
      }
    } catch (error) {
      if (load !== this.loads) return;
      this.loading = false;
      this.loadError = error;
    }
    this.emit();
    // A change came in while this was on its way: what it brought was already old.
    if (changes !== this.changes) void this.load();
  }

  /** Makes a change: shown now, sent in turn. A failure ends up in `failed`. */
  run(op: Op): void {
    this.push({ op });
  }

  /** The same for a form that waits for the answer: rejects instead of using `failed`. */
  save(op: Op): Promise<void> {
    return new Promise((resolve, reject) => this.push({ op, settle: { resolve, reject } }));
  }

  private push(entry: Queued): void {
    const { op } = entry;
    this.changes++;
    this.shown = [...this.shown, op];
    this.queue.push(entry);
    if (op.kind === "tick" || op.kind === "tickRepeat") this.settle(op.id, op.done);
    this.emit();
    void this.drain();
  }

  private settle(id: string, done: boolean): void {
    const next = new Set(this.settling);
    if (done) next.add(id);
    else next.delete(id);
    this.settling = next;
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => this.settleNow(true), SETTLE_MS);
  }

  private settleNow(thenLoad: boolean): void {
    clearTimeout(this.settleTimer);
    if (this.settling.size > 0) {
      this.settling = new Set();
      this.emit();
    }
    if (thenLoad) void this.load();
  }

  private async drain(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    for (let entry = this.queue.shift(); entry; entry = this.queue.shift()) {
      this.active = entry;
      try {
        await withTimeout(sendOp(this.api, entry.op));
        this.active = null;
        this.changes++;
        entry.settle?.resolve();
        if (isAdd(entry.op)) this.emit();
      } catch (error) {
        this.active = null;
        this.changes++;
        this.fail(entry, error);
        const subject = isAdd(entry.op) ? subjectOf(entry.op) : null;
        const waiting = this.queue;
        this.queue = [];
        for (const next of waiting) {
          // No answer at all: the rest wouldn't get one either. A failed add takes its own later changes along.
          if (subject !== null && subjectOf(next.op) === subject) this.takeBack(next, error);
          else if (isOffline(error)) this.fail(next, error);
          else this.queue.push(next);
        }
        this.emit();
      }
    }
    this.sending = false;
    void this.load();
  }

  private takeBack(entry: Queued, error: unknown): void {
    this.shown = this.shown.filter((op) => op !== entry.op);
    if (entry.op.kind === "tick" || entry.op.kind === "tickRepeat") {
      const next = new Set(this.settling);
      next.delete(entry.op.id);
      this.settling = next;
    }
    entry.settle?.reject(error);
  }

  private fail(entry: Queued, error: unknown): void {
    this.takeBack(entry, error);
    if (!entry.settle) this.failed = [...this.failed, { op: entry.op, error }];
  }

  /** Sends failed changes again (the same ones, so nothing is made twice). */
  retry(failures: readonly Failure[]): void {
    this.failed = this.failed.filter((f) => !failures.includes(f));
    for (const { op } of failures) this.run(op);
    this.emit();
  }

  discard(failures: readonly Failure[]): void {
    this.failed = this.failed.filter((f) => !failures.includes(f));
    this.emit();
  }

  /** Stops the timer (the page is closing). */
  stop(): void {
    clearTimeout(this.settleTimer);
  }
}
