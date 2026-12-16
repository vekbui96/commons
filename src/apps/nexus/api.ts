/**
 * Calls to /api/apps/nexus/ (private build only), all through src/api/client.ts
 * with appApiUrl("nexus", ...). Contract: docs/api-contract.md ("nexus", owner routes).
 */
import { appApiUrl, getJson, sendJson } from "@/api/client";
import type {
  Character,
  CreatedDevice,
  Device,
  Fact,
  LogEntry,
  NexusHealth,
  Note,
  Prefs,
  Task,
  TestNotification,
  Turn,
} from "./types";

export const APP_ID = "nexus";

export function makeApi(base: string | null) {
  const url = (path: string) => appApiUrl(APP_ID, path, base);
  const id = (v: string | number) => encodeURIComponent(String(v));
  return {
    health: () => getJson<NexusHealth>(url("health")),
    devices: () => getJson<{ devices: Device[] }>(url("devices")),
    createDevice: (name: string) => sendJson<CreatedDevice>(url("devices"), "POST", { name }, base),
    revokeDevice: (deviceId: string) =>
      sendJson<{ device: Device; dropped: number }>(url(`devices/${id(deviceId)}/revoke`), "POST", {}, base),
    character: () => getJson<{ character: Character }>(url("character")),
    saveCharacter: (c: Partial<Character>) =>
      sendJson<{ character: Character }>(url("character"), "PUT", c, base),
    prefs: () => getJson<{ prefs: Prefs }>(url("prefs")),
    savePrefs: (p: Partial<Prefs>) => sendJson<{ prefs: Prefs }>(url("prefs"), "PUT", p, base),
    notes: (limit = 50) => getJson<{ notes: Note[] }>(url(`notes?limit=${limit}`)),
    deleteNote: (noteId: string) => sendJson<object>(url(`notes/${id(noteId)}`), "DELETE", undefined, base),
    tasks: (limit = 50) => getJson<{ tasks: Task[] }>(url(`tasks?limit=${limit}`)),
    cancelTask: (taskId: string) =>
      sendJson<{ task: Task }>(url(`tasks/${id(taskId)}/cancel`), "POST", {}, base),
    facts: (limit = 100) => getJson<{ facts: Fact[] }>(url(`facts?limit=${limit}`)),
    deleteFact: (factId: number) => sendJson<object>(url(`facts/${id(factId)}`), "DELETE", undefined, base),
    history: (limit = 50) => getJson<{ turns: Turn[] }>(url(`history?limit=${limit}`)),
    logs: (limit = 50) => getJson<{ entries: LogEntry[] }>(url(`logs?limit=${limit}`)),
    testNotification: (body: TestNotification = {}) =>
      sendJson<{ queued: { device: string; id: string; cursor: number }[] }>(
        url("test-notification"),
        "POST",
        body,
        base,
      ),
  };
}

export type NexusApi = ReturnType<typeof makeApi>;
