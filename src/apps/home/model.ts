/**
 * Pure logic for the home app (tested in model.test.ts): the state reducer fed by
 * GET /devices, the live stream and optimistic actions; room grouping; error and
 * banner wording; small number helpers.
 */
import { ApiError } from "@/api/client";
import type { ActionName, Device, DevicesBody, Hub, Room } from "./types";

// ---------- state ----------

export type HomeEvent =
  | { type: "snapshot"; body: DevicesBody }
  | { type: "device"; device: Device }
  | { type: "removed"; id: string }
  | { type: "hub"; hub: Hub }
  /** Show the expected result at once, before HA confirms. */
  | { type: "optimistic"; device: Device }
  /** The action failed: put `previous` back, unless something newer replaced the guess meanwhile. */
  | { type: "rollback"; optimistic: Device; previous: Device }
  /** HA accepted: its answer replaces the guess. */
  | { type: "confirmed"; hub: Hub; device: Device };

function upsert(devices: Device[], device: Device): Device[] {
  const i = devices.findIndex((d) => d.id === device.id);
  if (i === -1) return sortDevices([...devices, device]);
  const next = devices.slice();
  next[i] = device;
  return next;
}

function sortDevices(devices: Device[]): Device[] {
  return devices
    .slice()
    .sort((a, b) => (a.roomId ?? "~").localeCompare(b.roomId ?? "~") || a.name.localeCompare(b.name));
}

export function homeReducer(state: DevicesBody, event: HomeEvent): DevicesBody {
  switch (event.type) {
    case "snapshot":
      return event.body;
    case "device":
    case "optimistic":
      return { ...state, devices: upsert(state.devices, event.device) };
    case "confirmed":
      return { ...state, hub: event.hub, devices: upsert(state.devices, event.device) };
    case "removed":
      return { ...state, devices: state.devices.filter((d) => d.id !== event.id) };
    case "hub": {
      const stale = !event.hub.reachable;
      return {
        ...state,
        hub: event.hub,
        devices: state.devices.map((d) => (d.stale === stale ? d : { ...d, stale })),
      };
    }
    case "rollback": {
      const current = state.devices.find((d) => d.id === event.optimistic.id);
      if (current !== event.optimistic) return state;
      return { ...state, devices: upsert(state.devices, event.previous) };
    }
  }
}

/** The device as it should look once `action` lands (null when there's nothing to guess). */
export function optimistic(
  device: Device,
  action: ActionName,
  params: Record<string, number | string> = {},
): Device | null {
  const attrs = device.attributes;
  switch (action) {
    case "turn_on":
      return { ...device, state: "on" };
    case "turn_off":
      return { ...device, state: "off" };
    case "set_brightness":
      return typeof params.brightness === "number"
        ? { ...device, state: "on", attributes: { ...attrs, brightness: params.brightness } }
        : null;
    case "set_temperature":
      return typeof params.temperature === "number"
        ? { ...device, attributes: { ...attrs, targetTemperature: params.temperature } }
        : null;
    case "set_hvac_mode":
      return typeof params.mode === "string"
        ? { ...device, state: params.mode, attributes: { ...attrs, hvacMode: params.mode } }
        : null;
    case "set_volume":
      return typeof params.volume === "number"
        ? { ...device, attributes: { ...attrs, volume: params.volume } }
        : null;
    case "play":
      return { ...device, state: "playing" };
    case "pause":
      return { ...device, state: "paused" };
  }
}

// ---------- validation of what the API sends ----------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export function isHub(v: unknown): v is Hub {
  return isObject(v) && typeof v.configured === "boolean" && typeof v.reachable === "boolean";
}

export function isDevice(v: unknown): v is Device {
  return (
    isObject(v) &&
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    typeof v.domain === "string" &&
    typeof v.state === "string" &&
    isObject(v.attributes) &&
    Array.isArray(v.actions)
  );
}

export function isDevicesBody(v: unknown): v is DevicesBody {
  return (
    isObject(v) &&
    isHub(v.hub) &&
    Array.isArray(v.rooms) &&
    Array.isArray(v.devices) &&
    v.devices.every(isDevice)
  );
}

/** Turns one SSE message into a reducer event, or null when it can't be read. */
export function parseStreamEvent(type: string, data: string): HomeEvent | null {
  let body: unknown;
  try {
    body = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObject(body)) return null;
  switch (type) {
    case "snapshot":
      return isDevicesBody(body) ? { type: "snapshot", body } : null;
    case "device":
      return isDevice(body.device) ? { type: "device", device: body.device } : null;
    case "removed":
      return typeof body.id === "string" ? { type: "removed", id: body.id } : null;
    case "hub":
      return isHub(body.hub) ? { type: "hub", hub: body.hub } : null;
    default:
      return null;
  }
}

// ---------- rooms ----------

export interface RoomGroup {
  id: string;
  name: string;
  devices: Device[];
}

export const NO_ROOM = "No room";

/** Devices by room, in the rooms' order, with a "No room" group last for devices without an area. */
export function groupByRoom(devices: Device[], rooms: Room[]): RoomGroup[] {
  const known = new Map(rooms.map((r) => [r.id, r]));
  const groups = new Map<string, RoomGroup>();
  for (const room of rooms) groups.set(room.id, { id: room.id, name: room.name, devices: [] });
  const loose: Device[] = [];
  for (const device of devices) {
    const group = device.roomId !== null && known.has(device.roomId) ? groups.get(device.roomId) : undefined;
    if (group) group.devices.push(device);
    else loose.push(device);
  }
  const result = [...groups.values()].filter((g) => g.devices.length > 0);
  if (loose.length > 0) result.push({ id: "__none", name: NO_ROOM, devices: loose });
  return result;
}

// ---------- wording ----------

export interface Banner {
  tone: "info" | "warn" | "danger";
  title: string;
  text: string;
}

export const NOT_CONFIGURED: Banner = {
  tone: "info",
  title: "Home Assistant isn't connected yet",
  text: "The server has no Home Assistant address or token yet. Devices show up here once it's set up.",
};

/** The hub banner, or null when Home Assistant is connected. */
export function hubBanner(hub: Hub | null, now: number = Date.now()): Banner | null {
  if (hub === null || !hub.configured) return NOT_CONFIGURED;
  if (hub.reachable) return null;
  const seen = hub.lastSeen
    ? `Last heard from ${ago(hub.lastSeen, now)}.`
    : "Not heard from since the server started.";
  switch (hub.error) {
    case "hub_auth_failed":
      return {
        tone: "danger",
        title: "Home Assistant refused the server's token",
        text: `Make a new long-lived token for the dashboard user and set it on the server. ${seen} Controls are off.`,
      };
    case "hub_misconfigured":
      return {
        tone: "danger",
        title: "The server's Home Assistant address is wrong",
        text: `Check the address set on the server. ${seen} Controls are off.`,
      };
    default:
      return {
        tone: "warn",
        title: "Home Assistant isn't answering",
        text: `Showing the last-known state. ${seen} Controls come back when it does.`,
      };
  }
}

/** What went wrong with an action, a snapshot or a load, in plain words. Never empty. */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    const detail = typeof err.body.detail === "string" && err.body.detail ? ` (${err.body.detail})` : "";
    switch (err.code) {
      case "action_not_allowed":
        return "That control isn't allowed for this device.";
      case "rate_limited":
        return err.retryAfterSec !== null
          ? `Too many requests. Try again in ${err.retryAfterSec} s.`
          : "Too many requests. Try again in a minute.";
      case "ha_rejected":
        return `Home Assistant refused it${typeof err.body.haStatus === "number" ? ` (HTTP ${err.body.haStatus})` : ""}.`;
      case "device_unknown":
        return "Home Assistant doesn't know this device any more.";
      case "invalid_params":
        return `That value wasn't accepted${detail}.`;
      case "hub_unreachable":
        return "Home Assistant isn't answering.";
      case "hub_auth_failed":
        return "Home Assistant refused the server's token.";
      case "hub_not_configured":
        return "Home Assistant isn't connected yet.";
      case "origin_not_allowed":
        return "This only works on the private Commons.";
      case "csrf_token_invalid":
        return "The session expired. Reload the page.";
    }
    if (err.status >= 500)
      return `The server had a problem (${err.code ?? err.status}). Try again in a moment.`;
    return `That didn't work (${err.code ?? err.status}).`;
  }
  return "Couldn't reach the server. Check the connection and try again.";
}

const ACTION_LABELS: Record<string, string> = {
  turn_on: "Turned on",
  turn_off: "Turned off",
  set_brightness: "Brightness",
  set_temperature: "Set point",
  set_hvac_mode: "Mode",
  set_volume: "Volume",
  pause: "Paused",
  play: "Played",
};

export function actionLabel(action: string, params: Record<string, unknown> | null): string {
  const label = ACTION_LABELS[action] ?? action;
  const value = params ? Object.values(params)[0] : undefined;
  if (value === undefined || value === null) return label;
  const suffix = action === "set_brightness" || action === "set_volume" ? "%" : "";
  return `${label} ${String(value)}${suffix}`;
}

// ---------- numbers and times ----------

/** "just now", "5 min ago", "3 h ago", then a date. */
export function ago(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "an unknown time";
  const sec = Math.max(0, Math.round((now - t) / 1000));
  if (sec < 45) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** A clock time for the activity list ("6:01 PM"), with the date when it isn't today. */
export function clock(iso: string, now: number = Date.now()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date(now).toDateString()
    ? time
    : `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${time}`;
}

/** The set point step: half a degree in °C, one in °F. */
export function tempStep(unit: string | null): number {
  return unit === "°F" ? 1 : 0.5;
}

export function clamp(value: number, min: number | null | undefined, max: number | null | undefined): number {
  let v = value;
  if (typeof min === "number") v = Math.max(min, v);
  if (typeof max === "number") v = Math.min(max, v);
  return v;
}

/** One step up or down from `value`, snapped to the step and kept within min/max. */
export function stepTemp(
  value: number,
  direction: 1 | -1,
  step: number,
  min: number | null | undefined,
  max: number | null | undefined,
): number {
  // Round first so float noise (20.000001) doesn't skip a step.
  const units = Math.round((value / step) * 1000) / 1000;
  const next = direction > 0 ? (Math.floor(units) + 1) * step : (Math.ceil(units) - 1) * step;
  return clamp(Math.round(next * 10) / 10, min, max);
}

export function formatTemp(value: number | null | undefined, unit: string | null): string {
  if (typeof value !== "number") return "–";
  return `${Number.isInteger(value) ? value : value.toFixed(1)}${unit ?? "°"}`;
}

/** The server keeps a still for 10 s before refresh=1 fetches a new one. */
export const SNAPSHOT_REFRESH_SEC = 10;

/** Seconds until a refresh may fetch a new still (0 = now). */
export function refreshWaitSec(takenAt: string | null, now: number = Date.now()): number {
  if (!takenAt) return 0;
  const t = Date.parse(takenAt);
  if (!Number.isFinite(t)) return 0;
  return clamp(Math.ceil(SNAPSHOT_REFRESH_SEC - (now - t) / 1000), 0, SNAPSHOT_REFRESH_SEC);
}

export const HVAC_LABELS: Record<string, string> = {
  off: "Off",
  heat: "Heat",
  cool: "Cool",
  heat_cool: "Heat/Cool",
  auto: "Auto",
  dry: "Dry",
  fan_only: "Fan",
};

export function hvacLabel(mode: string): string {
  return HVAC_LABELS[mode] ?? mode.replace(/_/g, " ");
}

export function canDo(device: Device, action: ActionName): boolean {
  return device.actions.includes(action);
}
