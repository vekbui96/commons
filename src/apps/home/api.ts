/**
 * Calls to /api/apps/home/ (private build only), all through src/api/client.ts
 * with appApiUrl("home", ...). Contract: docs/api-contract.md ("home").
 */
import { appApiUrl, getBlobWithHeaders, getJson, sendJson } from "@/api/client";
import type { ActionRequest, ActionResult, AuditEntry, DevicesBody, HomeHealth } from "./types";

export const APP_ID = "home";

/** What the live stream needs from the browser's EventSource (a fake in tests and stories). */
export interface EventStream {
  readonly readyState: number;
  onopen: ((ev: Event) => unknown) | null;
  onerror: ((ev: Event) => unknown) | null;
  addEventListener(type: string, listener: (ev: MessageEvent<string>) => void): void;
  close(): void;
}

export type OpenStream = (url: string) => EventStream;

const browserStream: OpenStream = (url) => new EventSource(url);

export function makeApi(base: string | null, openStream: OpenStream = browserStream) {
  const url = (path: string) => appApiUrl(APP_ID, path, base);
  return {
    health: () => getJson<HomeHealth>(url("health")),
    devices: () => getJson<DevicesBody>(url("devices")),
    action: (id: string, request: ActionRequest) =>
      sendJson<ActionResult>(url(`devices/${encodeURIComponent(id)}/actions`), "POST", request, base),
    /** A still as a Blob plus its taken-at time. `refresh` asks for a new one (kept one older than 10 s). */
    snapshot: async (id: string, refresh: boolean) => {
      const { blob, headers } = await getBlobWithHeaders(
        url(`cameras/${encodeURIComponent(id)}/snapshot${refresh ? "?refresh=1" : ""}`),
      );
      return { blob, takenAt: headers.get("X-Snapshot-Taken-At") };
    },
    audit: (limit = 50) => getJson<{ entries: AuditEntry[] }>(url(`audit?limit=${limit}`)),
    events: () => openStream(url("events")),
  };
}

export type HomeApi = ReturnType<typeof makeApi>;
