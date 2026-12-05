/** @jsxRuntime automatic */
/**
 * "Give feedback" on every story in the Components host: a toolbar button and
 * a panel with a note, an optional screenshot of the story canvas and Submit.
 * It sends a normal feedback batch to the Commons API on the same origin
 * (one item: area {app, part: "component: <Name> (<story id>)"}, route = the
 * story URL, viewport from the canvas width), so it lands in Ops Feedback
 * like any batch. Works for composed refs too (their frames are same-origin).
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { addons, types, useGlobals, useStorybookApi, useStorybookState } from "storybook/manager-api";
import { useTheme } from "storybook/theming";
import { captureFrame, previewFrame } from "./capture.ts";
import { createClient, describeError, type Progress } from "./client.ts";
import { buildItem, componentName, LIMITS, partFor, type StoryRef } from "./payload.ts";
import { appForRef } from "../refs.ts";

export const ADDON_ID = "commons-feedback-addon";
const TOOL_ID = `${ADDON_ID}/tool`;
const PANEL_ID = `${ADDON_ID}/panel`;

const client = createClient();

function useCurrentStory(): StoryRef | null {
  const api = useStorybookApi();
  const state = useStorybookState();
  const data = api.getCurrentStoryData() as
    { id?: string; title?: string; refId?: string; type?: string } | undefined;
  if (!data?.id || !data.title || state.storyId !== data.id) return null;
  // A ref's entries carry the ref's own id (the sidebar prefixes it as "<ref>_<id>").
  const own =
    data.refId && data.id.startsWith(`${data.refId}_`) ? data.id.slice(data.refId.length + 1) : data.id;
  return { id: own, title: data.title, refId: data.refId };
}

const icon = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 5h16v11H9l-5 4V5z" />
    <path d="M8 9h8M8 12h5" />
  </svg>
);

interface PreviewWindow extends Window {
  __STORYBOOK_PREVIEW__?: {
    onUpdateGlobals?: (update: { globals: Record<string, unknown> }) => Promise<unknown>;
    onForceRemount?: (request: { storyId: string }) => Promise<unknown>;
  };
}

/**
 * Composed Storybooks don't get the host's toolbar globals. Same origin, so
 * the host hands the theme to the current ref's preview itself (every app's
 * Storybook reads globals.theme). Retries while the frame is still loading.
 */
/** The theme each ref's preview window was last given (every app's Storybook starts light). */
const applied = new WeakMap<Window, string>();

function useThemeToRefs() {
  const [globals] = useGlobals();
  const state = useStorybookState();
  const theme = typeof globals.theme === "string" ? globals.theme : null;
  const refId = state.refId;
  useEffect(() => {
    if (!theme || !refId) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const push = () => {
      const frame = previewFrame(document, refId);
      const win = frame?.contentWindow as PreviewWindow | null | undefined;
      if (win && (applied.get(win) ?? "light") === theme) return;
      const preview = win?.__STORYBOOK_PREVIEW__;
      try {
        if (preview?.onUpdateGlobals) {
          // Remount too: some renderers (Solid) read globals only when a story mounts.
          const own = state.storyId.startsWith(`${refId}_`)
            ? state.storyId.slice(refId.length + 1)
            : state.storyId;
          applied.set(win!, theme);
          void preview
            .onUpdateGlobals({ globals: { theme } })
            .then(() => preview.onForceRemount?.({ storyId: own }))
            .catch(() => {});
          return;
        }
      } catch {
        // A preview that isn't ready yet: try again below.
      }
      if (++tries < 20) timer = setTimeout(push, 250);
    };
    push();
    return () => clearTimeout(timer);
  }, [theme, refId, state.storyId]);
}

function Tool() {
  const api = useStorybookApi();
  useThemeToRefs();
  return (
    <button
      type="button"
      title="Give feedback on this component"
      data-feedback-tool=""
      onClick={() => {
        api.setSelectedPanel(PANEL_ID);
        api.togglePanel(true);
        // Phone layout: the panel is a drawer behind the bottom bar's "Open addon panel".
        document.querySelector<HTMLButtonElement>('button[aria-label="Open addon panel"]')?.click();
      }}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        height: 28,
        margin: "auto 4px",
        padding: "0 10px",
        border: "1px solid currentColor",
        borderRadius: 999,
        background: "transparent",
        color: "inherit",
        font: "inherit",
        fontSize: 12,
        cursor: "pointer",
      }}
    >
      {icon}
      Give feedback
    </button>
  );
}

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; items: number }
  | { kind: "error"; message: string };

function Panel({ active }: { active: boolean }) {
  const theme = useTheme();
  const story = useCurrentStory();
  const [note, setNote] = useState("");
  const [shot, setShot] = useState(true);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const progress = useRef<Progress>({});
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const storyKey = story ? `${story.refId ?? ""}:${story.id}` : "";

  // Another story: a fresh form (an unsent note stays only for its story).
  useEffect(() => {
    setStatus({ kind: "idle" });
    setNote("");
    progress.current = {};
  }, [storyKey]);

  useEffect(() => {
    if (active) noteRef.current?.focus();
  }, [active, storyKey]);

  if (!active) return null;

  const field: CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    font: "inherit",
    fontSize: 14,
    padding: 8,
    borderRadius: 6,
    border: `1px solid ${theme.appBorderColor}`,
    background: theme.input.background,
    color: theme.input.color,
  };
  const wrap: CSSProperties = { padding: 16, maxWidth: 640, fontSize: 14, lineHeight: 1.5 };

  if (!story) {
    return (
      <div style={wrap}>
        <p>Pick a story in the sidebar to give feedback on it.</p>
      </div>
    );
  }

  const name = componentName(story.title);

  async function submit() {
    if (!story || !note.trim()) return;
    setStatus({ kind: "sending" });
    try {
      const frame = shot ? previewFrame(document, story.refId) : null;
      let png: Blob | null = null;
      if (frame && !progress.current.screenshot) {
        try {
          png = await captureFrame(frame);
        } catch {
          png = null; // The note still goes; a capture problem never blocks it.
        }
      }
      const width =
        frame?.clientWidth ?? previewFrame(document, story.refId)?.clientWidth ?? window.innerWidth;
      const item = buildItem(story, note, { pathname: location.pathname, search: location.search, width });
      const batch = await client.sendFeedback(item, png, progress.current);
      progress.current = {};
      setNote("");
      setStatus({ kind: "sent", items: batch.items?.length || 1 });
    } catch (err) {
      setStatus({ kind: "error", message: describeError(err) });
    }
  }

  if (status.kind === "sent") {
    const n = status.items;
    return (
      <div style={wrap} data-feedback-sent="">
        <h2 style={{ fontSize: 16, margin: "0 0 8px" }}>Feedback sent</h2>
        <p style={{ margin: "0 0 12px" }} tabIndex={-1}>
          {n} {n === 1 ? "item" : "items"} went to the Commons loop. It turns them into plans you approve in
          Ops.
        </p>
        <button type="button" onClick={() => setStatus({ kind: "idle" })} style={buttonStyle(theme, false)}>
          Give more feedback
        </button>
      </div>
    );
  }

  const sending = status.kind === "sending";
  return (
    <form
      style={wrap}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      data-feedback-form=""
    >
      <p style={{ margin: "0 0 8px" }}>
        About <strong>{name}</strong>{" "}
        <span style={{ color: theme.textMutedColor }}>
          ({appForRef(story.refId)} · {partFor(story)})
        </span>
      </p>
      <label htmlFor="commons-feedback-note" style={{ display: "block", fontWeight: 700, marginBottom: 4 }}>
        Note
      </label>
      <textarea
        id="commons-feedback-note"
        ref={noteRef}
        rows={4}
        maxLength={LIMITS.note}
        value={note}
        placeholder="What would you change here?"
        onChange={(event) => setNote(event.target.value)}
        style={field}
        disabled={sending}
      />
      <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "8px 0 12px" }}>
        <input
          type="checkbox"
          checked={shot}
          onChange={(event) => setShot(event.target.checked)}
          disabled={sending}
        />
        Attach a screenshot of the story canvas
      </label>
      <p role="alert" style={{ color: theme.color.negativeText, margin: "0 0 8px", minHeight: 0 }}>
        {status.kind === "error" ? status.message : null}
      </p>
      <button type="submit" disabled={sending || !note.trim()} style={buttonStyle(theme, true)}>
        {sending ? "Sending…" : "Submit"}
      </button>
    </form>
  );
}

function buttonStyle(theme: ReturnType<typeof useTheme>, primary: boolean): CSSProperties {
  return {
    font: "inherit",
    fontSize: 14,
    fontWeight: 700,
    minHeight: 36,
    padding: "0 16px",
    borderRadius: 6,
    cursor: "pointer",
    border: `1px solid ${primary ? theme.color.secondary : theme.appBorderColor}`,
    background: primary ? theme.color.secondary : "transparent",
    color: primary ? theme.color.lightest : theme.color.defaultText,
  };
}

export function registerFeedbackAddon(): void {
  addons.register(ADDON_ID, () => {
    addons.add(TOOL_ID, {
      type: types.TOOL,
      title: "Give feedback",
      match: ({ viewMode }) => viewMode === "story",
      render: () => <Tool />,
    });
    addons.add(PANEL_ID, {
      type: types.PANEL,
      title: "Give feedback",
      render: ({ active }) => <Panel active={Boolean(active)} />,
    });
  });
}
