/**
 * The `home` contract's shapes (docs/api-contract.md, "home"). Types only.
 */

export type HubError = "hub_unreachable" | "hub_auth_failed" | "hub_misconfigured";

export interface Hub {
  configured: boolean;
  /** Live link to Home Assistant. */
  reachable: boolean;
  /** The last time HA answered (ISO), null if never since the API started. */
  lastSeen: string | null;
  error: HubError | null;
}

export interface Room {
  id: string;
  name: string;
}

export type Domain = "light" | "switch" | "climate" | "media_player" | "camera" | "sensor" | "binary_sensor";

export type ActionName =
  | "turn_on"
  | "turn_off"
  | "set_brightness"
  | "set_temperature"
  | "set_hvac_mode"
  | "set_volume"
  | "pause"
  | "play";

export interface DeviceAttributes {
  brightness?: number | null;
  supportsBrightness?: boolean | null;
  currentTemperature?: number | null;
  targetTemperature?: number | null;
  hvacMode?: string | null;
  hvacModes?: string[] | null;
  minTemp?: number | null;
  maxTemp?: number | null;
  volume?: number | null;
  muted?: boolean | null;
  mediaTitle?: string | null;
  unit?: string | null;
  deviceClass?: string | null;
}

export interface Device {
  id: string;
  name: string;
  domain: Domain;
  roomId: string | null;
  state: string;
  available: boolean;
  attributes: DeviceAttributes;
  actions: ActionName[];
  lastUpdated: string | null;
  stale: boolean;
}

export interface DevicesBody {
  hub: Hub;
  rooms: Room[];
  devices: Device[];
  temperatureUnit: string | null;
  updatedAt: string | null;
}

export interface ActionRequest {
  action: ActionName;
  params?: Record<string, number | string>;
}

export interface ActionResult {
  hub: Hub;
  device: Device;
  result: "accepted";
}

export interface AuditEntry {
  id: number;
  at: string;
  who: string;
  deviceId: string;
  action: string;
  params: Record<string, unknown> | null;
  result: string;
  haStatus: number | null;
  requestId: string | null;
}

export type HealthStatus = "ok" | "starting" | "degraded" | "down" | "misconfigured" | "disabled";

export interface HomeHealth {
  status: HealthStatus;
  configured: boolean;
  alert: boolean;
  detail: string | null;
  since: string | null;
  hub: Hub;
}

export interface Snapshot {
  url: string;
  /** X-Snapshot-Taken-At (ISO), or null when the API did not send it. */
  takenAt: string | null;
}
