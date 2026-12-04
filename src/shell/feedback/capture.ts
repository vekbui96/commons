import { LIMITS } from "./api";

/** A box in a window's viewport (CSS pixels). */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CaptureResult {
  png: Blob;
  /** Things in the box the library can't draw (they come out blank), for an honest note in the UI. */
  gaps: string[];
}

/** Smaller boxes than this are a click, not a selection. */
export const MIN_BOX = 8;

/** The box spanned by two points, in either drag direction. */
export function boxFrom(x1: number, y1: number, x2: number, y2: number): Box {
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
}

/** The overlap of two boxes, or null. */
export function intersect(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null;
}

/** Pixel scales to try, sharpest first; each keeps both sides within the API's 8192. */
export function scalesFor(box: Box, devicePixelRatio: number): number[] {
  const side = Math.max(box.width, box.height, 1);
  const cap = 8192 / side;
  const sharp = Math.min(Math.max(devicePixelRatio, 1), 2, cap);
  return sharp > 1 ? [sharp, Math.min(1, cap)] : [Math.min(1, cap)];
}

/** Elements the DOM-to-image step draws blank: other frames, video, plugin content. */
function gapsIn(doc: Document, box: Box, skip: (el: Element) => boolean): string[] {
  const found = new Set<string>();
  for (const el of doc.querySelectorAll("iframe, video, embed, object")) {
    if (skip(el)) continue;
    const r = el.getBoundingClientRect();
    if (!intersect(box, { x: r.left, y: r.top, width: r.width, height: r.height })) continue;
    found.add(el.tagName === "VIDEO" ? "video" : "embedded frames");
  }
  return [...found];
}

function backgroundOf(doc: Document): string | null {
  const view = doc.defaultView;
  if (!view) return null;
  for (const el of [doc.body, doc.documentElement]) {
    if (!el) continue;
    const bg = view.getComputedStyle(el).backgroundColor;
    if (bg && bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
  }
  return null;
}

/**
 * Draws one box of a document's viewport to a PNG with modern-screenshot
 * (client side; shadow DOM such as <ops-hub> included). `skip` leaves out
 * elements (the feedback overlay). Throws when the library fails or the PNG
 * is over the API's 4 MB even at 1x.
 */
export async function captureBox(
  doc: Document,
  box: Box,
  skip: (el: Element) => boolean = () => false,
): Promise<CaptureResult> {
  const view = doc.defaultView;
  if (!view) throw new Error("no window to capture");
  const { domToBlob } = await import("modern-screenshot");
  const left = box.x + view.scrollX;
  const top = box.y + view.scrollY;
  const width = Math.max(1, Math.round(box.width));
  const height = Math.max(1, Math.round(box.height));
  let last: Blob | null = null;
  for (const scale of scalesFor(box, view.devicePixelRatio)) {
    last = await domToBlob(doc.documentElement, {
      type: "image/png",
      width,
      height,
      scale,
      timeout: 15_000,
      backgroundColor: backgroundOf(doc),
      // Shift the page so the box sits at the top left of a box-sized canvas.
      style: { transform: `translate(${-left}px, ${-top}px)`, transformOrigin: "0 0" },
      filter: (node) => node.nodeType !== Node.ELEMENT_NODE || !skip(node as Element),
    });
    if (last.size <= LIMITS.screenshotBytes) return { png: last, gaps: gapsIn(doc, box, skip) };
  }
  throw new Error(`the PNG is ${Math.round((last?.size ?? 0) / 1024)} KB, over the 4 MB limit`);
}
