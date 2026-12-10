/**
 * The `home` contract as an in-memory fake with MADE-UP devices (the real ones
 * are private and never go in this public repo). Used by tests and stories.
 */
import { ApiError } from "@/api/client";
import type { EventStream, HomeApi } from "./api";
import { optimistic } from "./model";
import type { ActionName, AuditEntry, Device, DevicesBody, Hub } from "./types";

const AT = "2026-12-10T18:00:00.000Z";

const device = (d: Partial<Device> & Pick<Device, "id" | "name" | "domain">): Device => ({
  roomId: null,
  state: "off",
  available: true,
  attributes: {},
  actions: [],
  lastUpdated: AT,
  stale: false,
  ...d,
});

export function sampleDevices(): Device[] {
  return [
    device({
      id: "light.living_room_lamp",
      name: "Living room lamp",
      domain: "light",
      roomId: "living_room",
      state: "on",
      attributes: { brightness: 80, supportsBrightness: true },
      actions: ["turn_on", "turn_off", "set_brightness"],
    }),
    device({
      id: "switch.living_room_fan",
      name: "Living room fan plug",
      domain: "switch",
      roomId: "living_room",
      actions: ["turn_on", "turn_off"],
    }),
    device({
      id: "media_player.living_room_speaker",
      name: "Living room speaker",
      domain: "media_player",
      roomId: "living_room",
      state: "playing",
      attributes: { volume: 35, muted: false, mediaTitle: "Rainy afternoon mix" },
      actions: ["set_volume", "pause", "play"],
    }),
    device({
      id: "climate.hallway_thermostat",
      name: "Hallway thermostat",
      domain: "climate",
      roomId: "hallway",
      state: "heat",
      attributes: {
        currentTemperature: 19.5,
        targetTemperature: 21,
        hvacMode: "heat",
        hvacModes: ["off", "heat", "cool", "heat_cool"],
        minTemp: 10,
        maxTemp: 30,
      },
      actions: ["set_temperature", "set_hvac_mode"],
    }),
    device({
      id: "light.hallway_ceiling",
      name: "Hallway ceiling",
      domain: "light",
      roomId: "hallway",
      attributes: { brightness: null, supportsBrightness: false },
      actions: ["turn_on", "turn_off"],
    }),
    device({
      id: "camera.front_porch",
      name: "Front porch camera",
      domain: "camera",
      roomId: "outside",
      state: "idle",
    }),
    device({
      id: "sensor.garden_temperature",
      name: "Garden temperature",
      domain: "sensor",
      roomId: "outside",
      state: "7.5",
      attributes: { unit: "°C", deviceClass: "temperature" },
    }),
    device({
      id: "switch.spare_plug",
      name: "Spare plug",
      domain: "switch",
      roomId: null,
      available: false,
      state: "unavailable",
      actions: [],
    }),
  ];
}

export const sampleRooms = [
  { id: "living_room", name: "Living room" },
  { id: "hallway", name: "Hallway" },
  { id: "outside", name: "Outside" },
];

export const liveHub: Hub = { configured: true, reachable: true, lastSeen: AT, error: null };

export type FakeMode = "live" | "unreachable" | "auth_failed" | "not_configured" | "empty";

export interface FakeOptions {
  mode?: FakeMode;
  /** Fail every action with this error code (and status). */
  actionError?: { status: number; code: string; retryAfterSec?: number; body?: Record<string, unknown> };
  snapshotError?: { status: number; code: string };
  audit?: AuditEntry[];
  /** Make the stream fail to open (the browser gives up), like too_many_streams. */
  streamFails?: boolean;
}

/** A fake EventSource the test drives by hand with `emit`. */
export class FakeStream implements EventStream {
  readyState = 0;
  onopen: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  closed = false;
  private listeners = new Map<string, ((ev: MessageEvent<string>) => void)[]>();
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: (ev: MessageEvent<string>) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  emit(type: string, data: unknown) {
    const ev = new MessageEvent<string>(type, {
      data: typeof data === "string" ? data : JSON.stringify(data),
    });
    for (const l of this.listeners.get(type) ?? []) l(ev);
  }
  fail() {
    this.readyState = 2;
    this.onerror?.(new Event("error"));
  }
}

/**
 * The "camera still": a made-up drawing (a sky, a hill, a door), as SVG so it stays
 * readable here. The real API only sends JPEG, PNG or WebP stills.
 */
const STILL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">
<rect width="160" height="90" fill="lightsteelblue"/>
<ellipse cx="60" cy="100" rx="120" ry="40" fill="darkseagreen"/>
<rect x="104" y="34" width="30" height="40" fill="slategray"/>
<rect x="114" y="48" width="10" height="26" fill="dimgray"/>
</svg>`;

const err = (
  status: number,
  code: string,
  retryAfterSec: number | null = null,
  body: Record<string, unknown> = {},
) => new ApiError(status, code, `/api/apps/home/`, { ok: false, error: code, ...body }, retryAfterSec);

export function createFakeHome(options: FakeOptions = {}) {
  const mode = options.mode ?? "live";
  let devices = mode === "empty" ? [] : sampleDevices();
  const hub: Hub =
    mode === "live" || mode === "empty"
      ? liveHub
      : mode === "unreachable"
        ? { configured: true, reachable: false, lastSeen: AT, error: "hub_unreachable" }
        : mode === "auth_failed"
          ? { configured: true, reachable: false, lastSeen: null, error: "hub_auth_failed" }
          : { configured: false, reachable: false, lastSeen: null, error: null };
  if (!hub.reachable) devices = devices.map((d) => ({ ...d, stale: true }));
  const streams: FakeStream[] = [];
  const calls: { id: string; action: ActionName; params?: Record<string, number | string> }[] = [];
  let auditId = 3;
  const audit: AuditEntry[] = options.audit ?? [
    {
      id: 2,
      at: AT,
      who: "owner",
      deviceId: "light.living_room_lamp",
      action: "set_brightness",
      params: { brightness: 80 },
      result: "ok",
      haStatus: 200,
      requestId: "req-2",
    },
    {
      id: 1,
      at: "2026-12-10T17:40:00.000Z",
      who: "owner",
      deviceId: "climate.hallway_thermostat",
      action: "set_temperature",
      params: { temperature: 35 },
      result: "invalid_params",
      haStatus: null,
      requestId: "req-1",
    },
  ];

  const body = (): DevicesBody => ({
    hub,
    rooms: sampleRooms,
    devices,
    temperatureUnit: "°C",
    updatedAt: AT,
  });

  const api: HomeApi = {
    health: async () => ({
      status: mode === "not_configured" ? "disabled" : hub.reachable ? "ok" : "down",
      configured: hub.configured,
      alert: false,
      detail: null,
      since: null,
      hub,
    }),
    devices: async () => {
      if (mode === "not_configured") throw err(503, "hub_not_configured");
      return body();
    },
    action: async (id, request) => {
      calls.push({ id, ...request });
      const e = options.actionError;
      if (e) {
        audit.unshift({
          id: auditId++,
          at: new Date().toISOString(),
          who: "owner",
          deviceId: id,
          action: request.action,
          params: request.params ?? null,
          result: e.code,
          haStatus: null,
          requestId: null,
        });
        throw err(e.status, e.code, e.retryAfterSec ?? null, e.body);
      }
      const d = devices.find((x) => x.id === id);
      if (!d) throw err(404, "device_unknown");
      const next = optimistic(d, request.action, request.params) ?? d;
      devices = devices.map((x) => (x.id === id ? next : x));
      return { hub, device: next, result: "accepted" };
    },
    snapshot: async () => {
      if (options.snapshotError) throw err(options.snapshotError.status, options.snapshotError.code);
      return { blob: new Blob([STILL], { type: "image/svg+xml" }), takenAt: new Date().toISOString() };
    },
    audit: async (limit = 50) => ({ entries: audit.slice(0, limit) }),
    events: () => {
      const s = new FakeStream("/api/apps/home/events");
      streams.push(s);
      // Opens on the next tick and sends the snapshot, like the server.
      setTimeout(() => {
        if (s.closed) return;
        if (options.streamFails) {
          s.fail();
          return;
        }
        s.open();
        s.emit("snapshot", body());
      }, 0);
      return s;
    },
  };
  return { api, streams, calls, audit };
}
