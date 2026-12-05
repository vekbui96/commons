import { useState } from "react";
import { ApiError } from "@/api/client";
import { Button } from "@/ui";
import type { StudioApi } from "./api";
import { JobStatus } from "./JobStatus";
import { ModelView } from "./ModelView";
import { StateTag } from "./ProjectList";
import { SpecChecklist } from "./SpecChecklist";
import { failedStep, isWorking } from "./model";
import { useProject } from "./useProject";
import type { Limits, Project, Spec } from "./types";

export interface ProjectViewProps {
  api: StudioApi;
  id: string;
  onBack: () => void;
  limits?: Limits;
  pollMs?: number;
  debounceMs?: number;
}

const EMPTY_SPEC: Spec = {
  summary: "",
  parts: [],
  features: [],
  measurements: [],
  questions: [],
  confirmed: false,
  source: "user",
  updatedAt: "",
};

function SpecStep({
  api,
  project,
  replace,
}: {
  api: StudioApi;
  project: Project;
  replace: (p: Project) => void;
}) {
  const [spec, setSpec] = useState<Spec>(project.spec ?? EMPTY_SPEC);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<Project>, done: string | null) => {
    setSending(true);
    setError(null);
    setNote(null);
    try {
      replace(await fn());
      setNote(done);
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "spec_incomplete"
          ? "A measurement is still missing. Fill it in to continue."
          : err instanceof ApiError && err.code === "busy"
            ? "The studio is busy with this project. Try again in a moment."
            : "That didn't go through. Try again.",
      );
    } finally {
      setSending(false);
    }
  };
  return (
    <section aria-labelledby="s3d-spec-h" className="s3d-step">
      <h3 id="s3d-spec-h">Check what was read</h3>
      <p className="s3d-muted">
        Values written on your sketch win over estimates. Fix anything wrong and fill in what’s missing.
      </p>
      <SpecChecklist
        spec={spec}
        onChange={(next) => {
          setSpec(next);
          setNote(null);
        }}
        busy={sending}
        note={note}
        onSave={() => void run(() => api.saveSpec(project.id, spec), "Saved.")}
        onContinue={() => void run(() => api.generate(project.id, spec), null)}
      />
      {error && (
        <p className="s3d-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

/** One project: progress, the spec checklist, or the model, by its state. */
export function ProjectView({ api, id, onBack, limits, pollMs, debounceMs }: ProjectViewProps) {
  const { loaded, replace } = useProject(api, id, pollMs);
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const act = async (fn: () => Promise<Project>) => {
    setSending(true);
    setActionError(null);
    try {
      replace(await fn());
    } catch (err) {
      setActionError(
        err instanceof ApiError && err.code === "nothing_to_read"
          ? "Add a description or a picture first."
          : "That didn't go through. Try again.",
      );
    } finally {
      setSending(false);
    }
  };

  const back = (
    <Button variant="secondary" className="s3d-back" onClick={onBack}>
      ← All projects
    </Button>
  );

  if (loaded.state === "loading")
    return (
      <div className="s3d-project-view">
        {back}
        <p className="s3d-muted">Loading…</p>
      </div>
    );
  if (loaded.state === "missing" || loaded.state === "error")
    return (
      <div className="s3d-project-view">
        {back}
        <p className="s3d-error" role="alert">
          {loaded.state === "missing" ? "This project doesn't exist any more." : loaded.message}
        </p>
      </div>
    );

  const p = loaded.project;
  const hasModel = p.versions.length > 0;
  const working = isWorking(p.state);
  const showSpec = p.state === "spec_ready";
  const showModel = hasModel && !showSpec;
  const refining = working && hasModel && p.state !== "reading";

  return (
    <div className="s3d-project-view">
      {back}
      <header className="s3d-project-head">
        <h2>{p.name}</h2>
        <StateTag state={p.state} step={p.step} />
      </header>
      {p.description && <p className="s3d-project-desc">{p.description}</p>}
      {p.uploads.length > 0 && !showModel && (
        <ul className="s3d-thumbs" aria-label="Your pictures">
          {p.uploads.map((u, i) => (
            <li key={u.id} className="s3d-thumbs__item">
              <img src={api.uploadUrl(p.id, u.id)} alt={`Your picture ${i + 1}`} />
            </li>
          ))}
        </ul>
      )}
      {actionError && (
        <p className="s3d-error" role="alert">
          {actionError}
        </p>
      )}

      {p.state === "draft" && (
        <section className="s3d-step">
          <p>Not started yet.</p>
          <div className="s3d-actions">
            <Button onClick={() => void act(() => api.read(p.id))} disabled={sending}>
              {p.uploads.length > 0 ? "Read the pictures" : "Start"}
            </Button>
          </div>
        </section>
      )}

      {(working || p.state === "failed") && (
        <JobStatus
          state={p.state}
          step={p.step}
          error={p.error}
          failedStep={failedStep(p)}
          sending={sending}
          steps={refining ? ["cad", "render", "review"] : undefined}
          onRetry={() => void act(() => api.retry(p.id))}
          onCancel={() => void act(() => api.cancel(p.id))}
        />
      )}

      {showSpec && <SpecStep key={p.spec?.updatedAt ?? "none"} api={api} project={p} replace={replace} />}

      {showModel && (
        <ModelView
          api={api}
          project={p}
          replace={replace}
          {...(limits ? { limits } : {})}
          {...(pollMs === undefined ? {} : { pollMs })}
          {...(debounceMs === undefined ? {} : { debounceMs })}
        />
      )}
    </div>
  );
}
