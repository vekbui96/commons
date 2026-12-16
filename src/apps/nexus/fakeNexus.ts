/**
 * The `nexus` owner routes as an in-memory fake with MADE-UP data (never real
 * devices, notes or conversations). Used by tests and stories.
 */
import { ApiError } from "@/api/client";
import type { NexusApi } from "./api";
import type { Character, Device, Fact, LogEntry, NexusHealth, Note, Prefs, Task, Turn } from "./types";

const NOW = Date.parse("2026-12-16T12:00:00.000Z");
const iso = (minsAgo: number) => new Date(NOW - minsAgo * 60_000).toISOString();

export type FakeMode = "ok" | "not_deployed" | "disabled" | "empty" | "offline";

export interface FakeOptions {
  mode?: FakeMode;
  /** Every write answers this error. */
  writeError?: { status: number; code: string };
}

export function sampleDevices(): Device[] {
  return [
    {
      id: "nx-abcdefgh23",
      name: "Desk unit",
      character: "vela",
      createdAt: iso(9000),
      revokedAt: null,
      lastSeenAt: iso(3),
    },
    {
      id: "nx-qrstuvwx45",
      name: "Old prototype",
      character: "vela",
      createdAt: iso(20000),
      revokedAt: iso(8000),
      lastSeenAt: iso(8100),
    },
  ];
}

const sampleTasks = (): Task[] => [
  task("01JTASKQUEUED0001", "queued", "What's on the calendar tomorrow?", 2),
  task("01JTASKWAITING001", "waiting", "Summarise the open pull requests", 20, {
    detail: "plan budget hold",
  }),
  task("01JTASKDONE000001", "done", "How long do I boil an egg?", 90, {
    answer: "About nine minutes for a firm yolk.",
  }),
  task("01JTASKFAILED0001", "failed", "Check the weather", 300, { detail: "runner timed out" }),
];

function task(
  id: string,
  status: Task["status"],
  text: string,
  minsAgo: number,
  extra: Partial<Task> = {},
): Task {
  return {
    id,
    device: "nx-abcdefgh23",
    kind: "ask",
    text,
    status,
    detail: null,
    result: null,
    answer: null,
    runId: null,
    submittedAt: iso(minsAgo),
    createdAt: iso(minsAgo),
    updatedAt: iso(minsAgo - 1),
    finishedAt: status === "done" || status === "failed" ? iso(minsAgo - 1) : null,
    ...extra,
  };
}

export function createFakeNexus(options: FakeOptions = {}) {
  const mode = options.mode ?? "ok";
  const empty = mode === "empty" || mode === "disabled";
  let devices: Device[] = empty ? [] : sampleDevices();
  let character: Character = {
    id: "vela",
    name: "Vela",
    persona: "A calm navigator: steady, warm and brief.",
    voice: "bf_emma",
  };
  let prefs: Prefs = { notifyMinPriority: "low", healthAlerts: true, maxSentences: 4 };
  let notes: Note[] = empty
    ? []
    : [
        {
          id: "01JNOTE000000001",
          device: "nx-abcdefgh23",
          text: "Buy more filament",
          tags: ["errand"],
          at: iso(15),
        },
        { id: "01JNOTE000000002", device: null, text: "Idea: a focus timer card", tags: [], at: iso(600) },
      ];
  let tasks: Task[] = empty ? [] : sampleTasks();
  let facts: Fact[] = empty
    ? []
    : [
        { id: 2, text: "Prefers short answers in the morning", device: "nx-abcdefgh23", at: iso(100) },
        { id: 1, text: "Has a cat called Pixel", device: null, at: iso(5000) },
      ];
  const turns: Turn[] = empty
    ? []
    : [
        {
          turn: "01JTURN000000002",
          device: "nx-abcdefgh23",
          user: "Good morning",
          assistant: "Morning! Two tasks are waiting.",
          emotion: "happy",
          at: iso(30),
        },
        {
          turn: "01JTURN000000001",
          device: "nx-abcdefgh23",
          user: "What time is it?",
          assistant: "Just after ten.",
          emotion: null,
          at: iso(200),
        },
      ];
  const logs: LogEntry[] = empty
    ? []
    : [
        {
          device: "nx-abcdefgh23",
          level: "warn",
          msg: "wifi: reconnect after 3 tries",
          ctx: { rssi: -71 },
          at: NOW - 40 * 60_000,
        },
        {
          device: "nx-abcdefgh23",
          level: "error",
          msg: "audio: codec init failed",
          ctx: null,
          at: NOW - 400 * 60_000,
        },
      ];
  const calls: { method: string; path: string; body?: unknown }[] = [];
  let n = 0;

  const later = <T>(value: () => T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(value()), 0));
  const fail = (status: number, code: string) =>
    Promise.reject(new ApiError(status, code, "/api/apps/nexus/fake"));
  const read = <T>(value: () => T): Promise<T> => {
    if (mode === "not_deployed") return fail(404, "not_found");
    if (mode === "offline") return Promise.reject(new TypeError("Failed to fetch"));
    return later(value);
  };
  const write = <T>(method: string, path: string, body: unknown, value: () => T): Promise<T> => {
    calls.push({ method, path, body });
    if (options.writeError) return fail(options.writeError.status, options.writeError.code);
    return read(value);
  };

  const health = (): NexusHealth =>
    mode === "disabled"
      ? {
          ok: false,
          status: "disabled",
          alert: false,
          detail: "not set up: no device key and no operator key",
          since: iso(60),
        }
      : {
          ok: true,
          status: "ok",
          alert: false,
          detail: null,
          since: iso(600),
          devices: { total: devices.length, active: devices.filter((d) => !d.revokedAt).length },
        };

  const api: NexusApi = {
    health: () => read(health),
    devices: () => read(() => ({ devices: [...devices] })),
    createDevice: (name) => {
      if (mode === "disabled") {
        calls.push({ method: "POST", path: "devices", body: { name } });
        return fail(503, "not_configured");
      }
      return write("POST", "devices", { name }, () => {
        n += 1;
        const device: Device = {
          id: `nx-newdevice${n}`.slice(0, 13),
          name,
          character: character.id,
          createdAt: new Date(NOW).toISOString(),
          revokedAt: null,
          lastSeenAt: null,
        };
        devices = [...devices, device];
        return { device, secret: `fake-secret-${n}-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA` };
      });
    },
    revokeDevice: (id) =>
      write("POST", `devices/${id}/revoke`, {}, () => {
        devices = devices.map((d) => (d.id === id ? { ...d, revokedAt: new Date(NOW).toISOString() } : d));
        return { device: devices.find((d) => d.id === id)!, dropped: 2 };
      }),
    character: () => read(() => ({ character })),
    saveCharacter: (c) =>
      write("PUT", "character", c, () => {
        character = { ...character, ...c };
        return { character };
      }),
    prefs: () => read(() => ({ prefs })),
    savePrefs: (p) =>
      write("PUT", "prefs", p, () => {
        prefs = { ...prefs, ...p };
        return { prefs };
      }),
    notes: () => read(() => ({ notes: [...notes] })),
    deleteNote: (id) =>
      write("DELETE", `notes/${id}`, undefined, () => {
        notes = notes.filter((x) => x.id !== id);
        return {};
      }),
    tasks: () => read(() => ({ tasks: [...tasks] })),
    cancelTask: (id) =>
      write("POST", `tasks/${id}/cancel`, {}, () => {
        tasks = tasks.map((t) => (t.id === id ? { ...t, status: "cancelled" as const } : t));
        return { task: tasks.find((t) => t.id === id)! };
      }),
    facts: () => read(() => ({ facts: [...facts] })),
    deleteFact: (id) =>
      write("DELETE", `facts/${id}`, undefined, () => {
        facts = facts.filter((f) => f.id !== id);
        return {};
      }),
    history: () => read(() => ({ turns: [...turns] })),
    logs: () => read(() => ({ entries: [...logs] })),
    testNotification: (body = {}) => {
      const active = devices.filter((d) => !d.revokedAt);
      if (active.length === 0 && !options.writeError) {
        calls.push({ method: "POST", path: "test-notification", body });
        return fail(409, "no_devices");
      }
      return write("POST", "test-notification", body, () => ({
        queued: active.map((d, i) => ({ device: d.id, id: `01JMSG${i}`, cursor: i + 1 })),
      }));
    },
  };
  return { api, calls, now: NOW };
}
