import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { API_BASE } from "@/api/client";
import { NeedsApi } from "@/ui";
import { makeApi, type StudioApi } from "./api";
import { NewProject } from "./NewProject";
import { ProjectList } from "./ProjectList";
import { ProjectView } from "./ProjectView";
import { setupNote } from "./model";
import type { Status } from "./types";
import "./3d-studio.css";

export interface StudioProps {
  api: StudioApi;
  pollMs?: number;
  debounceMs?: number;
}

/** The studio's screens, picked by `?project=<id>` or `?new=1` after `#/apps/3d-studio`. */
export function Studio({ api, pollMs, debounceMs }: StudioProps) {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    let live = true;
    api.status().then(
      (s) => live && setStatus(s),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [api]);

  const project = params.get("project");
  const go = (next: Record<string, string>) => setParams(next);
  const note = setupNote(status);
  const limits = status?.limits;
  return (
    <div className="s3d">
      {note && (
        <p className="s3d-warn" role="note">
          {note}
        </p>
      )}
      {project ? (
        <ProjectView
          key={project}
          api={api}
          id={project}
          onBack={() => go({})}
          {...(limits ? { limits } : {})}
          {...(pollMs === undefined ? {} : { pollMs })}
          {...(debounceMs === undefined ? {} : { debounceMs })}
        />
      ) : params.get("new") === "1" ? (
        <NewProject
          api={api}
          onCreated={(id) => go({ project: id })}
          onCancel={() => go({})}
          {...(limits ? { limits } : {})}
        />
      ) : (
        <ProjectList api={api} onOpen={(id) => go({ project: id })} onNew={() => go({ new: "1" })} />
      )}
    </div>
  );
}

export default function StudioApp() {
  const api = useMemo(() => makeApi(API_BASE), []);
  return (
    <NeedsApi base={API_BASE}>
      <Studio api={api} />
    </NeedsApi>
  );
}
