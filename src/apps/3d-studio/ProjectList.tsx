import { useEffect, useState } from "react";
import { Button } from "@/ui";
import type { StudioApi } from "./api";
import { ago, stateLabel, stateTone } from "./model";
import type { ProjectState, ProjectSummary, StepInfo } from "./types";

export function StateTag({ state, step = null }: { state: ProjectState; step?: StepInfo | null }) {
  const tone = stateTone(state);
  return (
    <span className="s3d-tag" data-tone={tone}>
      {tone === "busy" && <span className="s3d-spinner" aria-hidden="true" />}
      {stateLabel({ state, step })}
    </span>
  );
}

export interface ProjectListProps {
  api: StudioApi;
  onOpen: (id: string) => void;
  onNew: () => void;
  now?: number;
}

/** Every project, newest change first. */
export function ProjectList({ api, onOpen, onNew, now }: ProjectListProps) {
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const load = () =>
      api.list().then(
        ({ projects }) => {
          if (!live) return;
          setList(projects);
          setFailed(false);
        },
        () => live && setFailed(true),
      );
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden") void load();
    }, 10_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [api]);

  const sorted = list ? [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : null;

  return (
    <div className="s3d-list">
      <div className="s3d-list__head">
        <p className="s3d-muted">
          Describe a part or snap a sketch; get a printable model with settings you can adjust.
        </p>
        <Button onClick={onNew}>New project</Button>
      </div>
      {failed && !sorted && (
        <p className="s3d-error" role="alert">
          Couldn’t load your projects.
        </p>
      )}
      {!sorted && !failed && <p className="s3d-muted">Loading…</p>}
      {sorted && sorted.length === 0 && (
        <p className="s3d-empty">No projects yet. Start one with a description or a photo of a sketch.</p>
      )}
      {sorted && sorted.length > 0 && (
        <ul className="s3d-projects" aria-label="Projects">
          {sorted.map((p) => (
            <li key={p.id}>
              <button type="button" className="s3d-project" onClick={() => onOpen(p.id)}>
                <span className="s3d-project__thumb" aria-hidden="true">
                  {p.previewRenderId ? (
                    <img src={api.previewUrl(p.previewRenderId, "iso")} alt="" loading="lazy" />
                  ) : (
                    <span>3D</span>
                  )}
                </span>
                <span className="s3d-project__main">
                  <span className="s3d-project__title">{p.name}</span>
                  <span className="s3d-project__meta">
                    <StateTag state={p.state} />
                    {p.versionCount > 0 && (
                      <span>
                        <span className="num">{p.versionCount}</span> version{p.versionCount === 1 ? "" : "s"}
                      </span>
                    )}
                    <span>{ago(p.updatedAt, now)}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
