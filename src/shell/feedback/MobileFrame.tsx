import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/** The phone width the Mobile tool shows. */
export const PHONE_WIDTH = 390;

export interface MobileFrameHandle {
  frame: HTMLIFrameElement | null;
}

/**
 * The Mobile tool: this page in a 390px frame (a same-origin iframe of the
 * private site, so the tools can read and capture it). The page behind is
 * inert while it shows. On close, the page follows the frame to its route.
 */
export const MobileFrame = forwardRef<MobileFrameHandle>(function MobileFrame(_props, ref) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  useImperativeHandle(ref, () => ({
    get frame() {
      return frameRef.current;
    },
  }));

  // Started once, at the route the page was on.
  const src = useRef(`${location.pathname}${location.search}${location.hash}`);

  useEffect(() => {
    const page = document.getElementById("root");
    page?.setAttribute("inert", "");
    const frame = frameRef.current;
    return () => {
      page?.removeAttribute("inert");
      try {
        const hash = frame?.contentWindow?.location.hash;
        if (hash !== undefined && hash !== location.hash) location.hash = hash;
      } catch {
        // The frame left this origin: stay where the page is.
      }
    };
  }, []);

  return (
    <div className="fb-mobile">
      <p className="fb-mobile__label">
        Mobile <span className="num">{PHONE_WIDTH}px</span>
      </p>
      <iframe
        ref={frameRef}
        className="fb-mobile__frame"
        src={src.current}
        title="This page at phone width"
      />
    </div>
  );
});
