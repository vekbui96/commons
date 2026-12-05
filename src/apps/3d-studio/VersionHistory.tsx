import { useState } from "react";
import { Button, Select } from "@/ui";
import { ORIGIN_LABEL, ago, diffVersions, formatValue } from "./model";
import type { RenderStatus, Version, VersionSummary } from "./types";

export interface VersionHistoryProps {
  versions: VersionSummary[];
  /** Full versions by id, as far as loaded (for compare). */
  details: Record<string, Version>;
  /** The version on screen. */
  selected: string | null;
  onSelect: (id: string) => void;
  /** An image URL for a render's iso preview. */
  previewSrc: (renderId: string) => string;
  now?: number;
}

const RENDER_NOTE: Record<RenderStatus, string> = {
  queued: "queued",
  rendering: "rendering",
  ready: "",
  failed: "didn't render",
};

/** Every version, newest first: pick one to view, or compare two. */
export function VersionHistory({
  versions,
  details,
  selected,
  onSelect,
  previewSrc,
  now,
}: VersionHistoryProps) {
  const sorted = [...versions].sort((a, b) => b.n - a.n);
  const [compare, setCompare] = useState(false);
  const [left, setLeft] = useState<string>(sorted[1]?.id ?? sorted[0]?.id ?? "");
  const [right, setRight] = useState<string>(sorted[0]?.id ?? "");
  if (sorted.length === 0) return <p className="s3d-muted">No versions yet.</p>;

  const sumA = sorted.find((v) => v.id === left);
  const sumB = sorted.find((v) => v.id === right);
  const a = details[left];
  const b = details[right];
  const changes = a && b ? diffVersions(a, b) : null;

  return (
    <div className="s3d-versions">
      <ul className="s3d-versions__list" aria-label="Versions">
        {sorted.map((v) => {
          const note = v.renderStatus ? RENDER_NOTE[v.renderStatus] : "";
          return (
            <li key={v.id}>
              <button
                type="button"
                className="s3d-version"
                aria-pressed={v.id === selected}
                onClick={() => onSelect(v.id)}
              >
                <span className="s3d-version__n num">v{v.n}</span>
                <span className="s3d-version__what">
                  {ORIGIN_LABEL[v.origin]}
                  {v.origin === "fix" && <span className="s3d-muted"> · round {v.round}</span>}
                </span>
                <span className="s3d-version__when">
                  {note && <span>{note} · </span>}
                  {ago(v.createdAt, now)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {sorted.length > 1 && (
        <Button variant="secondary" aria-expanded={compare} onClick={() => setCompare((c) => !c)}>
          {compare ? "Hide compare" : "Compare two versions"}
        </Button>
      )}
      {compare && (
        <div className="s3d-compare">
          <div className="s3d-compare__pick">
            <label>
              From
              <Select value={left} onChange={(e) => setLeft(e.target.value)}>
                {sorted.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.n}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              To
              <Select value={right} onChange={(e) => setRight(e.target.value)}>
                {sorted.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.n}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          {sumA && sumB && (
            <div className="s3d-compare__pics">
              {[sumA, sumB].map((s, i) => (
                <figure key={`${i}-${s.id}`}>
                  {s.previewRenderId ? (
                    <img src={previewSrc(s.previewRenderId)} alt={`Version ${s.n}, angled view`} />
                  ) : (
                    <span className="s3d-compare__none">No picture</span>
                  )}
                  <figcaption>
                    <span className="num">v{s.n}</span> · {ORIGIN_LABEL[s.origin]}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
          {left === right ? (
            <p className="s3d-muted">Pick two different versions.</p>
          ) : changes === null ? (
            <p className="s3d-muted">Loading the settings…</p>
          ) : changes.length === 0 ? (
            <p className="s3d-muted">Same settings; any difference is in the shape itself.</p>
          ) : (
            <table className="s3d-diff">
              <caption className="visually-hidden">
                Settings changed from v{sumA?.n} to v{sumB?.n}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Setting</th>
                  <th scope="col">v{sumA?.n}</th>
                  <th scope="col">v{sumB?.n}</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((c) => (
                  <tr key={c.name}>
                    <th scope="row">{c.label}</th>
                    <td className="num">{formatValue(c.from, c.unit)}</td>
                    <td className="num">{formatValue(c.to, c.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
