import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetTabBadges, useTabBadges } from "../tabBadges";
import {
  CONSULTING_COUNT_INTERVAL_MS,
  consultingPanelMounted,
  resetConsultingCountState,
  startConsultingCount,
} from "./background";
import {
  CONSULTING_API_BASE,
  CONSULTING_SESSION_URL,
  CONSULTING_TAB_ID,
  loaderUrl,
  standaloneUrl,
} from "./config";
import { ConsultingPanelView } from "./ConsultingPanel";
import {
  isConsultingDeskModule,
  loadConsultingDesk,
  resetConsultingDeskModule,
  type ConsultingDeskModule,
} from "./module";

/** A fake desk module: records mounts, unmounts and theme calls. */
function fakeDesk(opts: { throwOnMount?: boolean } = {}) {
  const mounts: Parameters<ConsultingDeskModule["mount"]>[1][] = [];
  let unmounts = 0;
  const themes: string[] = [];
  const mod: ConsultingDeskModule = {
    mount(el, o) {
      if (opts.throwOnMount) throw new Error("boom");
      const node = document.createElement("consulting-desk");
      if (o.clientId) node.setAttribute("client", o.clientId);
      el.appendChild(node);
      mounts.push(o);
      return {
        element: node,
        unmount() {
          unmounts++;
          node.remove();
        },
        setTheme: (t) => themes.push(t),
      };
    },
    unmount() {},
  };
  return { mod, mounts, themes, unmounts: () => unmounts };
}

function Badge() {
  const badges = useTabBadges();
  return <output data-testid="badge">{badges[CONSULTING_TAB_ID] ?? 0}</output>;
}

function fire(name: string, detail: unknown) {
  const node = document.querySelector("consulting-desk")!;
  act(() => {
    node.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  });
}

beforeEach(() => {
  resetTabBadges();
  resetConsultingCountState();
  resetConsultingDeskModule();
  document.documentElement.removeAttribute("data-theme");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("consulting config and module", () => {
  it("builds URLs from the origin with a minute cache-buster, no host written", () => {
    expect(loaderUrl(120_000 + 59_999, "https://example.test")).toBe(
      "https://example.test/consulting/embed/v1.js?t=2",
    );
    expect(standaloneUrl("https://example.test")).toBe("https://example.test/consulting/");
  });

  it("recognises the module shape and shares one import, retrying after a failure", async () => {
    expect(isConsultingDeskModule(fakeDesk().mod)).toBe(true);
    expect(isConsultingDeskModule({ mount() {} })).toBe(false);
    const failing = vi.fn(() => Promise.reject(new Error("404")));
    await expect(loadConsultingDesk(failing)).rejects.toThrow("404");
    const ok = vi.fn(() => Promise.resolve("mod"));
    await expect(loadConsultingDesk(ok)).resolves.toBe("mod");
    await expect(loadConsultingDesk(ok)).resolves.toBe("mod");
    expect(ok).toHaveBeenCalledTimes(1);
  });
});

describe("ConsultingPanel", () => {
  it("mounts the desk with the contract's options and the sub-route as clientId", async () => {
    const desk = fakeDesk();
    render(
      <ConsultingPanelView
        load={() => Promise.resolve(desk.mod)}
        sub="c001-sample"
        stickyHeader={() => null}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Loading Consulting");
    await waitFor(() => expect(desk.mounts).toHaveLength(1));
    expect(desk.mounts[0]).toMatchObject({
      apiBase: CONSULTING_API_BASE,
      sessionUrl: CONSULTING_SESSION_URL,
      clientId: "c001-sample",
      embedded: true,
      theme: "system",
    });
    expect(screen.getByTestId("consulting-host")).not.toHaveAttribute("hidden");
  });

  it("the route drives the client attribute, and navigate events drive the route", async () => {
    const desk = fakeDesk();
    const onSubChange = vi.fn();
    const { rerender } = render(
      <ConsultingPanelView
        load={() => Promise.resolve(desk.mod)}
        onSubChange={onSubChange}
        stickyHeader={() => null}
      />,
    );
    await waitFor(() => expect(desk.mounts).toHaveLength(1));
    expect(desk.mounts[0]).not.toHaveProperty("clientId");
    const load = () => Promise.resolve(desk.mod);
    rerender(
      <ConsultingPanelView
        load={load}
        sub="c002-other"
        onSubChange={onSubChange}
        stickyHeader={() => null}
      />,
    );
    // A new `load` restarts the mount; the attribute follows the route either way.
    await waitFor(() =>
      expect(document.querySelector("consulting-desk")?.getAttribute("client")).toBe("c002-other"),
    );

    fire("consulting-desk:navigate", { clientId: "c003-third" });
    expect(onSubChange).toHaveBeenLastCalledWith("c003-third");
    fire("consulting-desk:navigate", { clientId: null });
    expect(onSubChange).toHaveBeenLastCalledWith(undefined);
    onSubChange.mockClear();
    fire("consulting-desk:navigate", { clientId: "c002-other" });
    expect(onSubChange).not.toHaveBeenCalled();
    fire("consulting-desk:navigate", { clientId: `c004-${"x".repeat(40)}` });
    expect(onSubChange).not.toHaveBeenCalled();
    // Desk views are routes too (docs/consulting-desk-contract.md, "Routes"): one kebab segment.
    fire("consulting-desk:navigate", { clientId: "agent-planner" });
    expect(onSubChange).toHaveBeenLastCalledWith("agent-planner");
    fire("consulting-desk:navigate", { clientId: "workflows" });
    expect(onSubChange).toHaveBeenLastCalledWith("workflows");
  });

  it("count events set the tab badge", async () => {
    const desk = fakeDesk();
    render(
      <>
        <Badge />
        <ConsultingPanelView load={() => Promise.resolve(desk.mod)} stickyHeader={() => null} />
      </>,
    );
    await waitFor(() => expect(desk.mounts).toHaveLength(1));
    fire("consulting-desk:count", { count: 3, overdue: 3, gates: 0 });
    expect(screen.getByTestId("badge")).toHaveTextContent("3");
  });

  it("passes the theme through and sets the sticky offset from the header", async () => {
    const desk = fakeDesk();
    const header = document.createElement("header");
    header.getBoundingClientRect = () => ({ height: 63.2 }) as DOMRect;
    render(<ConsultingPanelView load={() => Promise.resolve(desk.mod)} stickyHeader={() => header} />);
    await waitFor(() => expect(desk.mounts).toHaveLength(1));
    expect(screen.getByTestId("consulting-host").style.getPropertyValue("--consulting-sticky-top")).toBe(
      "64px",
    );
    document.documentElement.setAttribute("data-theme", "dark");
    await waitFor(() => expect(desk.themes).toContain("dark"));
  });

  it("a loader that fails shows a notice with Retry, logged, never silent", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const desk = fakeDesk();
    let fail = true;
    const load = vi.fn(() => (fail ? Promise.reject(new Error("404")) : Promise.resolve(desk.mod)));
    render(<ConsultingPanelView load={load} stickyHeader={() => null} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("The consulting desk didn't load.");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("404"));
    expect(screen.getByRole("link", { name: /own page/ })).toHaveAttribute("href", standaloneUrl());
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(desk.mounts).toHaveLength(1));
  });

  it("a crash in mount shows the crashed notice", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const desk = fakeDesk({ throwOnMount: true });
    render(<ConsultingPanelView load={() => Promise.resolve(desk.mod)} stickyHeader={() => null} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong in this tab.");
  });

  it("unmounts the desk when the panel goes", async () => {
    const desk = fakeDesk();
    const { unmount } = render(
      <ConsultingPanelView load={() => Promise.resolve(desk.mod)} stickyHeader={() => null} />,
    );
    await waitFor(() => expect(desk.mounts).toHaveLength(1));
    unmount();
    expect(desk.unmounts()).toBe(1);
  });
});

describe("consulting background count", () => {
  it("polls fetchCount while visible, sets the badge, and stands down while the panel is mounted", async () => {
    vi.useFakeTimers();
    let t = 1_000_000;
    const fetchCount = vi.fn(() => Promise.resolve({ date: "2026-12-07", count: 2, overdue: 2, gates: 0 }));
    render(<Badge />);
    const stop = startConsultingCount({ load: () => Promise.resolve({ fetchCount }), now: () => t });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetchCount).toHaveBeenCalledWith(expect.objectContaining({ apiBase: CONSULTING_API_BASE }));
    expect(screen.getByTestId("badge")).toHaveTextContent("2");

    const release = consultingPanelMounted();
    t += CONSULTING_COUNT_INTERVAL_MS;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CONSULTING_COUNT_INTERVAL_MS);
    });
    expect(fetchCount).toHaveBeenCalledTimes(1);
    release();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetchCount).toHaveBeenCalledTimes(2);
    stop();
  });

  it("a failed count keeps the badge and logs a warning", async () => {
    vi.useFakeTimers();
    const warn = vi.fn();
    const stop = startConsultingCount({
      load: () => Promise.resolve({ fetchCount: () => Promise.reject(new Error("503")) }),
      warn,
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(warn).toHaveBeenCalledWith("consulting: couldn't read the badge: 503");
    stop();
  });
});
