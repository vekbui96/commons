import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/ui";
import type { StudioApi } from "./api";
import {
  DEFAULT_LIMITS,
  POLL_MS,
  RERENDER_DEBOUNCE_MS,
  STEP_LABEL,
  errorText,
  isWorking,
  resolveValues,
  sameValues,
} from "./model";
import { ParamSliders } from "./ParamSliders";
import { Presets } from "./Presets";
import { ReviewTimeline } from "./ReviewTimeline";
import { StlViewer } from "./StlViewer";
import { VersionHistory } from "./VersionHistory";
import { useVersionDetails } from "./useProject";
import type { ParamValues, PreviewView, Project, Render, Version } from "./types";

export interface ModelViewProps {
  api: StudioApi;
  project: Project;
  replace: (p: Project) => void;
  debounceMs?: number;
  pollMs?: number;
  limits?: { note: number; presetName: number; fixRounds: number };
}

const VIEWS: { view: PreviewView; label: string }[] = [
  { view: "iso", label: "Angled" },
  { view: "front", label: "Front" },
  { view: "side", label: "Side" },
  { view: "top", label: "Top" },
];

/** The model screen: viewer, previews, sliders, AI review, change box, versions, presets, downloads. */
export function ModelView({
  api,
  project,
  replace,
  debounceMs = RERENDER_DEBOUNCE_MS,
  pollMs = POLL_MS,
  limits = DEFAULT_LIMITS,
}: ModelViewProps) {
  const { details, put } = useVersionDetails(api, project.versions);
  const newestReady = [...project.versions].reverse().find((v) => v.renderStatus === "ready") ?? null;
  const follow = project.currentVersionId ?? newestReady?.id ?? project.versions.at(-1)?.id ?? null;
  // A version picked by hand stays on screen; otherwise follow the project's current one.
  const [picked, setPicked] = useState<string | null>(null);
  const selectedId = picked && project.versions.some((v) => v.id === picked) ? picked : follow;
  const summary = project.versions.find((v) => v.id === selectedId) ?? null;
  const version: Version | null = selectedId ? (details[selectedId] ?? null) : null;
  const render: Render | null = version?.render ?? null;
  const aiRunning = isWorking(project.state);

  // ---- the selected version's render: poll it while queued or rendering ----
  const renderId = render?.id ?? null;
  const renderStatus = render?.status ?? null;
  const renderBusy = renderStatus === "queued" || renderStatus === "rendering";
  useEffect(() => {
    if (!renderBusy || !renderId || !version) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      api.getRender(renderId).then(
        (r) => {
          if (r.status !== renderStatus) put({ ...version, render: r, values: r.values });
        },
        () => undefined,
      );
    }, pollMs);
    return () => clearInterval(timer);
  }, [api, renderBusy, renderId, renderStatus, version, put, pollMs]);

  // ---- STL bytes for the viewer: the last one shown stays up while the next renders ----
  const cache = useRef(new Map<string, ArrayBuffer>());
  const [stl, setStl] = useState<ArrayBuffer | null>(null);
  const [stlFailed, setStlFailed] = useState(false);
  const stlPath = renderStatus === "ready" ? (render?.files?.stl ?? null) : null;
  useEffect(() => {
    if (!stlPath) {
      // Keep the last model up while the next one renders; otherwise there is none to show.
      if (!renderBusy) setStl(null);
      return;
    }
    const hit = cache.current.get(stlPath);
    if (hit) {
      setStl(hit);
      return;
    }
    let live = true;
    api.stl(stlPath).then(
      (buf) => {
        cache.current.set(stlPath, buf);
        if (live) {
          setStl(buf);
          setStlFailed(false);
        }
      },
      () => live && setStlFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, stlPath, renderBusy]);

  // ---- sliders: local values, debounced re-render, one request at a time ----
  const params = useMemo(() => version?.params ?? [], [version?.params]);
  const base = useMemo(() => resolveValues(params, version?.values ?? {}), [params, version?.values]);
  const [values, setValues] = useState<ParamValues>(base);
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) setValues(base);
  }, [base]);
  const [sendState, setSendState] = useState<"idle" | "waiting" | "sending" | "failed">("idle");
  const [sendError, setSendError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const queued = useRef<ParamValues | null>(null);

  const send = async (versionId: string, next: ParamValues) => {
    if (inFlight.current) {
      queued.current = next;
      return;
    }
    inFlight.current = true;
    setSendState("sending");
    try {
      const res = await api.render(versionId, next);
      put({ ...res.version, render: res.render });
      setSendState("idle");
      setSendError(null);
    } catch (err) {
      setSendState("failed");
      const field = (err as { body?: { field?: unknown } }).body?.field;
      setSendError(typeof field === "string" ? `The value for ${field} isn't allowed.` : null);
    } finally {
      inFlight.current = false;
      const again = queued.current;
      queued.current = null;
      if (again && !sameValues(again, next)) void send(versionId, again);
      else dirty.current = false;
    }
  };

  const onSliders = (next: ParamValues) => {
    setValues(next);
    if (timer.current) clearTimeout(timer.current);
    if (!version || sameValues(next, base)) {
      dirty.current = false;
      setSendState("idle");
      return;
    }
    dirty.current = true;
    setSendState("waiting");
    const id = version.id;
    timer.current = setTimeout(() => void send(id, next), debounceMs);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const sliderStatus =
    sendState === "waiting"
      ? "Re-rendering when you stop…"
      : sendState === "sending"
        ? "Sending…"
        : sendState === "failed"
          ? (sendError ?? "Couldn't start the re-render. Move a slider to try again.")
          : renderStatus === "queued"
            ? render?.queuePosition && render.queuePosition > 1
              ? `Queued to render (${render.queuePosition - 1} ahead)…`
              : "Queued to render…"
            : renderStatus === "rendering"
              ? "Rendering…"
              : renderStatus === "failed"
                ? `That didn't render. ${errorText(render?.error)}${render?.message ? ` ${render.message}` : ""}`
                : null;

  // ---- ask for a change ----
  const [change, setChange] = useState("");
  const [changeState, setChangeState] = useState<"idle" | "sending" | "failed">("idle");
  const askChange = async () => {
    const text = change.trim();
    if (!text || !version) return;
    setChangeState("sending");
    try {
      replace(await api.refine(project.id, version.id, text));
      setPicked(null);
      setChange("");
      setChangeState("idle");
    } catch {
      setChangeState("failed");
    }
  };

  const busyText =
    sendState === "waiting" || sendState === "sending" || renderBusy
      ? "Re-rendering…"
      : aiRunning && project.step
        ? `${STEP_LABEL[project.step.kind]}…`
        : null;
  const files = renderStatus === "ready" ? (render?.files ?? null) : null;
  const timeline = project.versions.map((s) => details[s.id]).filter((v): v is Version => v !== undefined);

  return (
    <div className="s3d-model">
      <div className="s3d-model__main">
        {stlFailed && !stl ? (
          <p className="s3d-error" role="alert">
            Couldn’t load the model file. The pictures below show it.
          </p>
        ) : (
          <StlViewer
            stl={stl}
            label={summary ? `Version ${summary.n} of ${project.name}` : project.name}
            busy={busyText}
          />
        )}
        {files && summary && (
          <section aria-labelledby="s3d-previews">
            <h3 id="s3d-previews">Previews of version {summary.n}</h3>
            <ul className="s3d-previews">
              {VIEWS.map(({ view, label }) => (
                <li key={view}>
                  <figure>
                    <img
                      src={api.fileUrl(files.previews[view])}
                      alt={`Version ${summary.n}, ${label.toLowerCase()} view`}
                      loading="lazy"
                    />
                    <figcaption>{label}</figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </section>
        )}
        {version?.notes && (
          <section aria-labelledby="s3d-notes">
            <h3 id="s3d-notes">Modeller’s notes</h3>
            <p className="s3d-prose">{version.notes}</p>
          </section>
        )}
      </div>

      <div className="s3d-model__side">
        <section aria-labelledby="s3d-settings">
          <h3 id="s3d-settings">Settings</h3>
          {version ? (
            <ParamSliders params={params} values={values} onChange={onSliders} status={sliderStatus} />
          ) : (
            <p className="s3d-muted">Loading…</p>
          )}
        </section>

        <section aria-labelledby="s3d-downloads">
          <h3 id="s3d-downloads">Download{summary ? ` version ${summary.n}` : ""}</h3>
          {files ? (
            <div className="s3d-downloads">
              <a className="ui-button ui-button--secondary" href={api.fileUrl(files.stl)} download>
                STL
              </a>
              <a className="ui-button ui-button--secondary" href={api.fileUrl(files["3mf"])} download>
                3MF (Creality Print / Orca)
              </a>
            </div>
          ) : (
            <p className="s3d-muted">
              {renderBusy ? "Ready when the render finishes." : "Nothing to download yet."}
            </p>
          )}
        </section>

        <section aria-labelledby="s3d-ask">
          <h3 id="s3d-ask">Ask for a change</h3>
          <form
            className="s3d-ask"
            onSubmit={(e) => {
              e.preventDefault();
              void askChange();
            }}
          >
            <label className="visually-hidden" htmlFor="s3d-change">
              What should change?
            </label>
            <textarea
              id="s3d-change"
              className="ui-input s3d-textarea"
              rows={3}
              maxLength={limits.note}
              placeholder="Round the back corners and add a screw hole in the base."
              value={change}
              disabled={aiRunning || changeState === "sending"}
              onChange={(e) => setChange(e.target.value)}
            />
            <p className="s3d-muted">
              For shape changes the sliders can’t make. Starts a new AI round from version {summary?.n ?? "…"}
              .
            </p>
            {changeState === "failed" && (
              <p className="s3d-error" role="alert">
                Couldn’t send that. Try again.
              </p>
            )}
            <Button
              type="submit"
              disabled={!change.trim() || !version || aiRunning || changeState === "sending"}
            >
              {changeState === "sending"
                ? "Sending…"
                : aiRunning
                  ? "Wait for the AI to finish"
                  : "Ask for the change"}
            </Button>
          </form>
        </section>

        <section aria-labelledby="s3d-presets">
          <h3 id="s3d-presets">Presets</h3>
          <Presets
            presets={project.presets}
            values={values}
            maxName={limits.presetName}
            disabled={!version}
            onApply={(p) => onSliders(resolveValues(params, p.values, values))}
            onSave={async (name) => {
              const res = await api.savePreset(project.id, name, values);
              replace(res.project);
            }}
            onDelete={async (p) => {
              replace(await api.deletePreset(p.id));
            }}
          />
        </section>
      </div>

      <div className="s3d-model__foot">
        <section aria-labelledby="s3d-review">
          <h3 id="s3d-review">AI review</h3>
          <ReviewTimeline versions={timeline} maxFixes={limits.fixRounds} />
        </section>
        <section aria-labelledby="s3d-versions">
          <h3 id="s3d-versions">Versions</h3>
          <VersionHistory
            versions={project.versions}
            details={details}
            selected={selectedId}
            previewSrc={(id) => api.previewUrl(id, "iso")}
            onSelect={(id) => {
              if (timer.current) clearTimeout(timer.current);
              dirty.current = false;
              setSendState("idle");
              setPicked(id);
              // The project opens on it next time too.
              api.setCurrent(id).then(replace, () => undefined);
            }}
          />
        </section>
      </div>
    </div>
  );
}
