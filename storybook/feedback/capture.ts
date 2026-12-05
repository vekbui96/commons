/**
 * A PNG of the story canvas: the preview iframe's visible viewport, drawn with
 * modern-screenshot (the Live feedback capture approach, src/shell/feedback/capture.ts).
 * The frame is on the same origin (/components/<app>/iframe.html), so its
 * document is readable.
 */
import { domToBlob } from "modern-screenshot";
import { LIMITS } from "./payload.ts";

/** The preview frame showing the current story (a ref's frame, or the host's own). */
export function previewFrame(doc: Document, refId: string | undefined): HTMLIFrameElement | null {
  const id = refId ? `storybook-ref-${refId}` : "storybook-preview-iframe";
  const el = doc.getElementById(id);
  return el instanceof HTMLIFrameElement ? el : null;
}

/** Pixel scales to try, sharpest first; each keeps both sides within the API's 8192. */
export function scalesFor(width: number, height: number, devicePixelRatio: number): number[] {
  const cap = 8192 / Math.max(width, height, 1);
  const sharp = Math.min(Math.max(devicePixelRatio, 1), 2, cap);
  return sharp > 1 ? [sharp, Math.min(1, cap)] : [Math.min(1, cap)];
}

export async function captureFrame(frame: HTMLIFrameElement): Promise<Blob> {
  const doc = frame.contentDocument;
  const view = doc?.defaultView;
  if (!doc || !view) throw new Error("the story frame isn't readable");
  const width = Math.max(1, Math.round(view.innerWidth));
  const height = Math.max(1, Math.round(view.innerHeight));
  const bg = view.getComputedStyle(doc.body).backgroundColor;
  let last: Blob | null = null;
  for (const scale of scalesFor(width, height, window.devicePixelRatio)) {
    last = await domToBlob(doc.documentElement, {
      type: "image/png",
      width,
      height,
      scale,
      timeout: 15_000,
      backgroundColor: bg && bg !== "rgba(0, 0, 0, 0)" ? bg : null,
      style: { transform: `translate(${-view.scrollX}px, ${-view.scrollY}px)`, transformOrigin: "0 0" },
    });
    if (last.size <= LIMITS.screenshotBytes) return last;
  }
  throw new Error(`the PNG is ${Math.round((last?.size ?? 0) / 1024)} KB, over the 4 MB limit`);
}
