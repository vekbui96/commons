/** Shapes of /api/apps/todo/ (docs/api-contract.md, "todo"). */
import type { Day } from "./dates";

export interface Item {
  id: string;
  text: string;
  /** The day it is planned for. */
  day: Day;
  done: boolean;
  /** The day it was ticked on. */
  doneDay: Day | null;
  doneAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/** ISO weekdays: 1 = Monday to 7 = Sunday. */
export type Weekday = number;

export interface Repeat {
  id: string;
  text: string;
  weekdays: Weekday[];
  startDay: Day;
  /** The last day it can be due, or null. */
  endDay: Day | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/** One repeat on one day. */
export interface Occurrence {
  repeatId: string;
  text: string;
  day: Day;
  due: boolean;
  done: boolean;
  doneAt: string | null;
}

/** GET /day/:day */
export interface DayView {
  day: Day;
  today: Day;
  open: Item[];
  done: Item[];
  repeats: Occurrence[];
  leftover: Item[];
}
