/**
 * Calls to /api/apps/todo/ (private build only), all through src/api/client.ts.
 * Contract: docs/api-contract.md ("todo"). Every write can be sent again safely.
 */
import { apiUrl, getJson, sendJson } from "@/api/client";
import type { Day } from "./dates";
import type { DayView, Item, Occurrence, Repeat, Weekday } from "./types";

/** Written out in full so check-dist can find it in the private build. */
export const PREFIX = "/api/apps/todo/";

export interface ItemPatch {
  text?: string;
  day?: Day;
  done?: boolean;
  /** Required with `done: true`. */
  today?: Day;
}

export interface RepeatPatch {
  text?: string;
  weekdays?: Weekday[];
  endDay?: Day | null;
}

export function makeApi(base: string | null) {
  const url = (path: string) => apiUrl(`${PREFIX}${path}`, base);
  const send = <T>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) =>
    sendJson<T>(url(path), method, body, base);
  const id = encodeURIComponent;
  return {
    day: (day: Day, today: Day) => getJson<DayView>(url(`day/${day}?today=${today}`)),
    order: (day: Day, ids: string[]) =>
      send<{ open: Item[]; ignored: string[] }>("PUT", `day/${day}/order`, { ids }),
    addItem: (item: { id: string; text: string; day: Day }) =>
      send<{ item: Item; duplicate: boolean }>("POST", "items", item),
    patchItem: (itemId: string, patch: ItemPatch) =>
      send<{ item: Item }>("PATCH", `items/${id(itemId)}`, patch),
    deleteItem: (itemId: string) => send<{ item: Item }>("DELETE", `items/${id(itemId)}`),
    restoreItem: (itemId: string) => send<{ item: Item }>("POST", `items/${id(itemId)}/restore`),
    repeats: () => getJson<{ repeats: Repeat[] }>(url("repeats")).then((r) => r.repeats),
    addRepeat: (repeat: { id: string; text: string; weekdays: Weekday[]; startDay: Day }) =>
      send<{ repeat: Repeat; duplicate: boolean }>("POST", "repeats", repeat),
    patchRepeat: (repeatId: string, today: Day, patch: RepeatPatch) =>
      send<{ repeat: Repeat }>("PATCH", `repeats/${id(repeatId)}`, { today, ...patch }),
    deleteRepeat: (repeatId: string) => send<{ repeat: Repeat }>("DELETE", `repeats/${id(repeatId)}`),
    restoreRepeat: (repeatId: string) => send<{ repeat: Repeat }>("POST", `repeats/${id(repeatId)}/restore`),
    tickRepeat: (repeatId: string, day: Day, done: boolean) =>
      send<{ occurrence: Occurrence }>("PUT", `repeats/${id(repeatId)}/days/${day}`, { done }),
  };
}

export type TodoApi = ReturnType<typeof makeApi>;
