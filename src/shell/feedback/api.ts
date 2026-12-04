import { ApiError, appApiUrl, getBlob, getJson, sendBinary, sendJson } from "@/api/client";

/**
 * The feedback inbox in the Commons API (docs/api-contract.md, `feedback`).
 * Private build only; every call goes through src/api/client.ts.
 */

export type Viewport = "desktop" | "mobile";
export type InboxState = "submitted" | "picked-up" | "planned" | "done" | "rejected";

export interface Area {
  app: string;
  part: string | null;
}

export interface Screenshot {
  bytes: number;
  width: number;
  height: number;
  sha256: string;
}

export interface Item {
  id: string;
  batchId: string;
  position: number;
  note: string;
  area: Area;
  route: string;
  viewport: Viewport;
  screenshot: Screenshot | null;
  createdAt: string;
  updatedAt: string;
}

export interface InboxStatus {
  state: InboxState;
  updatedAt: string;
  refs: string[];
  spool: "outbox" | "processed" | "missing";
}

export interface Batch {
  id: string;
  status: "draft" | "submitted";
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  items: Item[];
  inbox: InboxStatus | null;
}

export type BatchSummary = Omit<Batch, "items"> & { itemCount: number };

export interface Inbox {
  spoolReady: boolean;
  counts: Record<"draft" | InboxState, number>;
  batches: { id: string; submittedAt: string; itemCount: number; inbox: InboxStatus }[];
}

export interface ItemInput {
  note: string;
  area: Area;
  route: string;
  viewport: Viewport;
}

/** The contract's caps (also sent by the API in `limits`). */
export const LIMITS = {
  items: 30,
  drafts: 20,
  note: 4000,
  areaPart: 120,
  route: 500,
  screenshotBytes: 4 * 1024 * 1024,
};

const url = (path: string) => appApiUrl("feedback", path);
const enc = encodeURIComponent;

export async function listDrafts(): Promise<BatchSummary[]> {
  const body = await getJson<{ batches?: BatchSummary[] }>(url("batches?status=draft"));
  return Array.isArray(body.batches) ? body.batches : [];
}

export async function getBatch(id: string): Promise<Batch> {
  return (await getJson<{ batch: Batch }>(url(`batches/${enc(id)}`))).batch;
}

export async function createBatch(): Promise<Batch> {
  return (await sendJson<{ batch: Batch }>(url("batches"), "POST", {})).batch;
}

export async function addItem(batchId: string, input: ItemInput): Promise<Item> {
  return (await sendJson<{ item: Item }>(url(`batches/${enc(batchId)}/items`), "POST", input)).item;
}

export async function updateItem(batchId: string, itemId: string, patch: Partial<ItemInput>): Promise<Item> {
  const path = `batches/${enc(batchId)}/items/${enc(itemId)}`;
  return (await sendJson<{ item: Item }>(url(path), "PATCH", patch)).item;
}

export async function removeItem(batchId: string, itemId: string): Promise<void> {
  await sendJson(url(`batches/${enc(batchId)}/items/${enc(itemId)}`), "DELETE");
}

export async function putScreenshot(batchId: string, itemId: string, png: Blob): Promise<Item> {
  const path = `batches/${enc(batchId)}/items/${enc(itemId)}/screenshot`;
  return (await sendBinary<{ item: Item }>(url(path), "PUT", png, "image/png")).item;
}

/** The PNG of an item, as a Blob (it needs the owner's identity, so no plain <img src>). */
export function getScreenshot(batchId: string, itemId: string): Promise<Blob> {
  return getBlob(url(`batches/${enc(batchId)}/items/${enc(itemId)}/screenshot`));
}

export async function submitBatch(id: string): Promise<Batch> {
  return (await sendJson<{ batch: Batch }>(url(`batches/${enc(id)}/submit`), "POST")).batch;
}

export async function getInbox(): Promise<Inbox> {
  return getJson<Inbox>(url("inbox"));
}

/** A short, plain sentence for an error from any of the above. */
export function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case "too_many_items":
        return `This draft is full (${LIMITS.items} items). Submit it, then start another.`;
      case "too_many_drafts":
        return `There are already ${LIMITS.drafts} open drafts. Submit or delete one first.`;
      case "batch_submitted":
        return "That draft was already sent.";
      case "batch_empty":
        return "Add at least one item first.";
      case "spool_not_ready":
        return "The feedback inbox isn't set up on the server yet. Your draft is safe; try again later.";
      case "not_png":
      case "bad_dimensions":
      case "input_too_large":
        return "That screenshot is too large. Select a smaller area.";
      case "not_found":
        return "That draft or item is gone. Reload to see the latest.";
      default:
        if (err.status === 401 || err.status === 403)
          return "Feedback works only on the private site from your tailnet.";
        return `The server said no (${err.status}${err.code ? ` ${err.code}` : ""}).`;
    }
  }
  return "Can't reach the Commons API. Check you're on the tailnet.";
}
