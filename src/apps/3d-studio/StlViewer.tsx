import { useEffect, useRef, useState } from "react";
import { Button } from "@/ui";
import { readColors } from "./colors";
import type { ModelSize, Viewer, ViewerColors } from "./viewerTypes";

export interface StlViewerProps {
  /** The STL bytes to show; null while there is none yet. */
  stl: ArrayBuffer | null;
  /** What the model is, for screen readers ("Version 3 of Phone stand"). */
  label: string;
  /** Shown over the view while a new version renders (the old one stays visible). */
  busy?: string | null;
  /** Test seam: how the three.js part is loaded. Defaults to the lazy chunk. */
  loadViewer?: () => Promise<{ createViewer: (el: HTMLElement, colors: ViewerColors) => Viewer }>;
}

const lazyViewer = () => import("./viewer3d");

const mm = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(1));

/**
 * The 3D view of one STL: orbit (drag), zoom (wheel, pinch or the buttons),
 * reset, and a two-click measure tool. three.js loads only when this mounts.
 */
export function StlViewer({ stl, label, busy = null, loadViewer = lazyViewer }: StlViewerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unsupported">("loading");
  const [size, setSize] = useState<ModelSize | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);

  // Create the viewer once.
  useEffect(() => {
    let live = true;
    const stage = stageRef.current;
    if (!stage) return;
    loadViewer()
      .then(({ createViewer }) => {
        if (!live) return;
        viewerRef.current = createViewer(stage, readColors(stage));
        setStatus("ready");
      })
      .catch(() => live && setStatus("unsupported"));
    const scheme = window.matchMedia?.("(prefers-color-scheme: dark)");
    const recolor = () => viewerRef.current?.setColors(readColors(stage));
    const themeObserver = new MutationObserver(recolor);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    scheme?.addEventListener?.("change", recolor);
    return () => {
      live = false;
      themeObserver.disconnect();
      scheme?.removeEventListener?.("change", recolor);
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, [loadViewer]);

  // Load each new STL into it.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (status !== "ready" || !viewer || !stl) return;
    try {
      setSize(viewer.load(stl));
      setDistance(null);
    } catch {
      setSize(null);
    }
  }, [stl, status]);

  useEffect(() => {
    viewerRef.current?.setMeasure(measuring, setDistance);
    if (!measuring) setDistance(null);
  }, [measuring, status]);

  return (
    <figure className="s3d-viewer" aria-label={`3D view: ${label}`} data-testid="stl-viewer">
      <div className="s3d-viewer__stage" ref={stageRef} data-measuring={measuring || undefined}>
        {status === "loading" && <p className="s3d-viewer__overlay">Loading the 3D view…</p>}
        {status === "unsupported" && (
          <p className="s3d-viewer__overlay">
            This browser can’t show the 3D view. The pictures below show the model.
          </p>
        )}
        {status === "ready" && !stl && <p className="s3d-viewer__overlay">No model yet.</p>}
        {busy && (
          <p className="s3d-viewer__busy" role="status">
            <span className="s3d-spinner" aria-hidden="true" /> {busy}
          </p>
        )}
      </div>
      <figcaption className="s3d-viewer__bar">
        <div className="s3d-viewer__tools" role="group" aria-label="View controls">
          <Button
            variant="secondary"
            onClick={() => viewerRef.current?.reset()}
            disabled={status !== "ready" || !stl}
          >
            Reset view
          </Button>
          <Button
            variant="secondary"
            aria-label="Zoom in"
            onClick={() => viewerRef.current?.zoom(0.8)}
            disabled={status !== "ready" || !stl}
          >
            +
          </Button>
          <Button
            variant="secondary"
            aria-label="Zoom out"
            onClick={() => viewerRef.current?.zoom(1.25)}
            disabled={status !== "ready" || !stl}
          >
            −
          </Button>
          <Button
            variant="secondary"
            aria-pressed={measuring}
            onClick={() => setMeasuring((m) => !m)}
            disabled={status !== "ready" || !stl}
          >
            Measure
          </Button>
        </div>
        <p className="s3d-viewer__readout" aria-live="polite">
          {measuring ? (
            distance === null ? (
              "Tap two points on the model."
            ) : (
              <>
                Distance <span className="num">{mm(distance)} mm</span>
              </>
            )
          ) : size ? (
            <>
              Size <span className="num">{`${mm(size.x)} × ${mm(size.y)} × ${mm(size.z)} mm`}</span>
            </>
          ) : (
            "Drag to turn, scroll or pinch to zoom."
          )}
        </p>
      </figcaption>
    </figure>
  );
}
