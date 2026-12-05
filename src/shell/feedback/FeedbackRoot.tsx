import { useCallback, useEffect, useRef, useState } from "react";
import type * as api from "./api";
import { areaFromRoute, routeOf } from "./areas";
import { captureBox, intersect, type Box } from "./capture";
import { MobileFrame, type MobileFrameHandle } from "./MobileFrame";
import { ProposalRoot } from "./proposal/ProposalRoot";
import { ReviewDialog } from "./ReviewDialog";
import { SelectLayer } from "./SelectLayer";
import { setFeedbackActive, useFeedbackActive } from "./store";
import { Toolbar } from "./Toolbar";
import { DEFAULT_MODE } from "./tools";
import { NO_NOTE, useDraft } from "./useDraft";
import "./feedback.css";

/** Below this width the page itself counts as mobile. */
const PHONE_MAX = 640;

export interface FeedbackRootProps {
  /** The element this root renders into; captures leave it out. */
  host: HTMLElement;
}

/** Renders feedback mode while it is on (src/shell/feedback/store.ts), and an open app proposal. */
export function FeedbackRoot({ host }: FeedbackRootProps) {
  const active = useFeedbackActive();
  return (
    <>
      {active && <FeedbackMode host={host} />}
      <ProposalRoot host={host} />
    </>
  );
}

type Status = { text: string; tone: "neutral" | "ok" | "warn" };

function FeedbackMode({ host }: FeedbackRootProps) {
  const draft = useDraft();
  const { load } = draft;
  const [mode, setMode] = useState(DEFAULT_MODE);
  const [toggles, setToggles] = useState<ReadonlySet<string>>(new Set());
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const mobileRef = useRef<MobileFrameHandle>(null);
  const mobile = toggles.has("mobile");

  useEffect(() => {
    void load();
  }, [load]);

  // Room at the bottom of the page for the toolbar; focus goes back to the button on leave.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("has-feedback-dock");
    return () => {
      root.classList.remove("has-feedback-dock");
      document.querySelector<HTMLElement>("[data-feedback-trigger]")?.focus();
    };
  }, []);

  // Escape anywhere leaves the Screenshot tool, before the page sees it (an app page goes back on Escape).
  useEffect(() => {
    if (mode !== "screenshot" || reviewing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMode(DEFAULT_MODE);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [mode, reviewing]);

  /** The window the item is about: the phone frame when it shows, else this page. */
  const target = useCallback((): { win: Window; viewport: api.Viewport } => {
    const frameWin = mobile ? mobileRef.current?.frame?.contentWindow : null;
    if (frameWin) return { win: frameWin, viewport: "mobile" };
    return { win: window, viewport: window.innerWidth < PHONE_MAX ? "mobile" : "desktop" };
  }, [mobile]);

  const describe = useCallback((win: Window, viewport: api.Viewport): api.ItemInput => {
    const route = routeOf(win.location.hash);
    return { note: NO_NOTE, route, viewport, area: areaFromRoute(route) };
  }, []);

  async function capture(box: Box) {
    const { win, viewport } = target();
    let doc = document;
    let inDoc: Box = box;
    if (win !== window) {
      const frame = mobileRef.current?.frame;
      const r = frame?.getBoundingClientRect();
      const overlap = r && intersect(box, { x: r.left, y: r.top, width: r.width, height: r.height });
      if (!frame || !r || !overlap) {
        setStatus({ text: "Select inside the phone frame.", tone: "warn" });
        return;
      }
      doc = win.document;
      inDoc = { ...overlap, x: overlap.x - r.left, y: overlap.y - r.top };
    }

    setBusy(true);
    setStatus({ text: "Capturing…", tone: "neutral" });
    const input = describe(win, viewport);
    let png: Blob | undefined;
    let gaps: string[] = [];
    let failure: string | null = null;
    try {
      // Wait a frame so the selection box is gone before the page is drawn.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const shot = await captureBox(doc, inDoc, (el) => el === host);
      png = shot.png;
      gaps = shot.gaps;
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
    }
    try {
      const item = await draft.add(input, png);
      const n = item.position;
      if (failure) {
        setStatus({
          text: `Couldn't capture that area (${failure}). Item ${n} is saved without a screenshot; describe it in the note.`,
          tone: "warn",
        });
      } else if (gaps.length > 0) {
        setStatus({ text: `Item ${n} saved. ${gaps.join(" and ")} in it may show up blank.`, tone: "warn" });
      } else {
        setStatus({ text: `Item ${n} saved. Add its note when you're done.`, tone: "ok" });
      }
    } catch (err) {
      setStatus({ text: err instanceof Error ? err.message : String(err), tone: "warn" });
    } finally {
      setBusy(false);
    }
  }

  async function addNote(): Promise<api.Item | null> {
    const { win, viewport } = target();
    try {
      return await draft.add(describe(win, viewport));
    } catch (err) {
      setStatus({ text: err instanceof Error ? err.message : String(err), tone: "warn" });
      return null;
    }
  }

  function toggle(id: string) {
    setToggles((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const count = draft.batch?.items.length ?? 0;
  const shown: Status =
    status ??
    (draft.state.status === "loading"
      ? { text: "Loading your draft…", tone: "neutral" }
      : draft.state.status === "error"
        ? { text: draft.state.message, tone: "warn" }
        : {
            text:
              count === 0
                ? mode === "screenshot"
                  ? "Drag a box over what you mean. Enter: whole screen. Esc: back to Mouse."
                  : "Pick Screenshot and drag a box, or press Done to write a note."
                : `${count} ${count === 1 ? "item" : "items"} in your draft.`,
            tone: "neutral",
          });

  return (
    <div className="fb-root">
      {mobile && <MobileFrame ref={mobileRef} />}
      {mode === "screenshot" && !reviewing && (
        <SelectLayer
          busy={busy}
          onSelect={(box) => void capture(box)}
          onCancel={() => setMode(DEFAULT_MODE)}
        />
      )}
      <Toolbar
        mode={mode}
        toggles={toggles}
        itemCount={count}
        status={shown.text}
        statusTone={shown.tone}
        busy={busy}
        onMode={(id) => {
          setStatus(null);
          setMode(id);
        }}
        onToggle={toggle}
        onDone={() => {
          setStatus(null);
          setReviewing(true);
        }}
        onLeave={() => setFeedbackActive(false)}
      />
      {reviewing && (
        <ReviewDialog
          draft={draft}
          onAddNote={addNote}
          onClose={() => setReviewing(false)}
          onFinished={() => {
            setReviewing(false);
            setFeedbackActive(false);
          }}
        />
      )}
    </div>
  );
}
