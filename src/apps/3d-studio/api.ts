/**
 * Calls to /api/apps/3d-studio/ (private build only), all through
 * src/api/client.ts: reads with getJson/getBlob, writes with sendJson/sendBinary
 * (CSRF token from /api/session). Contract: docs/api-contract.md (`3d-studio`).
 */
import { apiUrl, getBlob, getJson, sendBinary, sendJson } from "@/api/client";
import type {
  Limits,
  ParamValues,
  Preset,
  Project,
  ProjectSummary,
  Render,
  Spec,
  Status,
  Upload,
  Version,
} from "./types";

export const APP_ID = "3d-studio";
export const PREFIX = `/api/apps/${APP_ID}/`;

/** A Blob's bytes (FileReader where Blob.arrayBuffer is missing: older Safari, jsdom). */
export function bytesOf(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsArrayBuffer(blob);
  });
}

type Method = "POST" | "PUT" | "PATCH" | "DELETE";

export function makeApi(base: string | null) {
  const url = (path: string) => apiUrl(`${PREFIX}${path.replace(/^\/+/, "")}`, base);
  /** A file path the API gave: absolute (`/api/apps/3d-studio/...`) or relative to the app prefix. */
  const fileUrl = (path: string) => (path.startsWith("/api/") ? apiUrl(path, base) : url(path));
  const get = <T>(path: string) => getJson<T>(url(path));
  const send = <T>(path: string, method: Method, body?: unknown) =>
    sendJson<T>(url(path), method, body, base);
  const p = (id: string) => `projects/${encodeURIComponent(id)}`;
  const v = (id: string) => `versions/${encodeURIComponent(id)}`;
  const project = (r: Promise<{ project: Project }>) => r.then((x) => x.project);

  return {
    fileUrl,
    uploadUrl: (projectId: string, uploadId: string) =>
      url(`${p(projectId)}/uploads/${encodeURIComponent(uploadId)}`),
    previewUrl: (renderId: string, view: string) =>
      url(`renders/${encodeURIComponent(renderId)}/preview/${view}.png`),
    status: () => get<Status & { ok: true }>("status"),
    list: () => get<{ projects: ProjectSummary[]; limits: Limits }>("projects"),
    get: (id: string) => project(get(p(id))),
    create: (name: string, description: string) =>
      project(send("projects", "POST", description ? { name, description } : { name })),
    remove: (id: string) => send<unknown>(p(id), "DELETE"),
    upload: (id: string, file: Blob) =>
      sendBinary<{ upload: Upload; project: Project }>(
        url(`${p(id)}/uploads`),
        "POST",
        file,
        file.type || "image/jpeg",
        base,
      ),
    read: (id: string) => project(send(`${p(id)}/read`, "POST")),
    saveSpec: (id: string, spec: Spec) => project(send(`${p(id)}/spec`, "PUT", { spec })),
    generate: (id: string, spec: Spec) => project(send(`${p(id)}/generate`, "POST", { spec })),
    refine: (id: string, versionId: string, note: string) =>
      project(send(`${p(id)}/refine`, "POST", { versionId, note })),
    cancel: (id: string) => project(send(`${p(id)}/cancel`, "POST")),
    retry: (id: string) => project(send(`${p(id)}/retry`, "POST")),
    savePreset: (id: string, name: string, values: ParamValues) =>
      send<{ preset: Preset; project: Project }>(`${p(id)}/presets`, "POST", { name, values }),
    deletePreset: (presetId: string) => project(send(`presets/${encodeURIComponent(presetId)}`, "DELETE")),
    version: (id: string) => get<{ version: Version }>(v(id)).then((r) => r.version),
    render: (versionId: string, values: ParamValues) =>
      send<{ version: Version; render: Render }>(`${v(versionId)}/render`, "POST", { values }),
    setCurrent: (versionId: string) => project(send(`${v(versionId)}/current`, "POST")),
    getRender: (id: string) =>
      get<{ render: Render }>(`renders/${encodeURIComponent(id)}`).then((r) => r.render),
    /** The STL bytes for the viewer. */
    stl: (path: string) => getBlob(fileUrl(path)).then(bytesOf),
  };
}

export type StudioApi = ReturnType<typeof makeApi>;
