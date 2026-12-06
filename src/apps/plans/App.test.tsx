import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { resetReachability } from "@/api/client";
import { Plans } from "./App";
import { makeApi } from "./api";
import { createFakePlans, fakeFetch, type FakeOptions } from "./fakePlans";

const mermaid = vi.hoisted(() => ({
  render: vi.fn(async (code: string) => `<svg data-test="diagram">${code.length}</svg>`),
}));
vi.mock("./renderMermaid", () => ({ renderMermaid: mermaid.render, useThemeKey: () => "light" }));

let search = "";
function Where() {
  search = useLocation().search;
  return null;
}

function setup(path = "/apps/plans", options: FakeOptions = {}) {
  vi.stubGlobal("fetch", vi.fn(fakeFetch(createFakePlans(options))));
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Plans api={makeApi("")} />
      <Where />
    </MemoryRouter>,
  );
  return { user };
}

beforeEach(() => {
  mermaid.render.mockClear();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetReachability();
});

describe("plans board", () => {
  it("shows every plan as a card, newest first, with status, phase and open questions", async () => {
    setup();
    const list = await screen.findByRole("list", { name: "Plans" });
    const cards = within(list).getAllByRole("link");
    expect(cards).toHaveLength(6);
    expect(cards[0]).toHaveTextContent("Garden watering helper");
    expect(cards[0]).toHaveTextContent("Approved");
    expect(cards[0]).toHaveTextContent("Phase 1");
    expect(cards[0]).toHaveTextContent("Dec 1, 2026");
    expect(cards[0]).toHaveTextContent("3 open questions");
    expect(within(list).getByText("Reading list (no frontmatter)").closest("a")).toHaveTextContent(
      "No status",
    );
  });

  it("filters by status", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /^Parked/ }));
    expect(search).toBe("?status=parked");
    const list = screen.getByRole("list", { name: "Plans" });
    expect(within(list).getAllByRole("link")).toHaveLength(1);
    expect(list).toHaveTextContent("Board game shelf");
    await user.click(screen.getByRole("button", { name: /^No status/ }));
    expect(screen.getByRole("list", { name: "Plans" })).toHaveTextContent("Reading list");
  });

  it("explains plans_not_ready instead of a blank page", async () => {
    setup("/apps/plans", { plans: "not_ready" });
    expect(await screen.findByRole("alert")).toHaveTextContent(/plans checkout isn't ready/);
  });
});

describe("plan page", () => {
  it("renders the plan: open questions on top, decisions highlighted, tables, code, diagrams", async () => {
    setup("/apps/plans?plan=2026-12-01-garden-watering");
    expect(
      await screen.findByRole("heading", { name: "Garden watering helper", level: 2 }),
    ).toBeInTheDocument();
    const open = screen.getByRole("region", { name: /^Open questions \d/ });
    expect(
      within(open)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["How many zones at first?", "Does the log need a chart?", "Water on rainy days?"]);
    const decisions = screen.getByRole("region", { name: "Ve's decisions (2026-12-01)" });
    expect(decisions).toHaveClass("pl-decisions");
    expect(decisions).toHaveTextContent("Start with one zone; more later.");
    expect(screen.getByRole("table")).toHaveTextContent("when it ranand how long");
    expect(screen.getByText('const zones = ["front", "back"];')).toBeInTheDocument();
    await waitFor(() => expect(mermaid.render).toHaveBeenCalledWith(expect.stringContaining("flowchart LR")));
    expect(await screen.findByRole("img", { name: "Diagram" })).toBeInTheDocument();
  });

  it("never runs raw HTML from a plan: it shows as text", async () => {
    setup("/apps/plans?plan=2026-12-01-garden-watering");
    await screen.findByRole("heading", { name: "Garden watering helper", level: 2 });
    expect(screen.getByText(/<b>/)).toBeInTheDocument();
    expect(document.querySelector(".pl-md b")).toBeNull();
  });

  it("keeps links between plans in the app", async () => {
    const { user } = setup("/apps/plans?plan=2026-12-01-garden-watering");
    await screen.findByRole("heading", { name: "Garden watering helper", level: 2 });
    expect(screen.getByRole("link", { name: "earlier idea" })).toHaveAttribute(
      "href",
      "/apps/plans?plan=2026-11-20-rain-barrel",
    );
    expect(screen.getByRole("link", { name: /somewhere outside/ })).toHaveAttribute("target", "_blank");
    await user.click(screen.getByRole("link", { name: "sensor notes" }));
    expect(await screen.findByRole("heading", { name: "Sensor notes", level: 2 })).toBeInTheDocument();
    expect(search).toBe(`?doc=${encodeURIComponent("2026-12-01-garden-watering/sensors.md")}`);
    await user.click(screen.getByRole("link", { name: "plan" }));
    expect(
      await screen.findByRole("heading", { name: "Garden watering helper", level: 2 }),
    ).toBeInTheDocument();
  });

  it("lists the folder's other docs", async () => {
    setup("/apps/plans?plan=2026-12-01-garden-watering");
    const docs = await screen.findByRole("navigation", { name: "Also in this plan" });
    expect(within(docs).getByRole("link", { name: "Sensor notes" })).toBeInTheDocument();
  });

  it("says when a plan isn't there or a file is too big", async () => {
    setup("/apps/plans?plan=nope");
    expect(await screen.findByRole("alert")).toHaveTextContent(/no such plan/);
  });

  it("file too large", async () => {
    setup(`/apps/plans?doc=${encodeURIComponent("huge/README.md")}`);
    expect(await screen.findByRole("alert")).toHaveTextContent(/512 KB/);
  });
});

describe("how it works", () => {
  it("shows the map by group; a box opens its details with code, deploy, plan and connections", async () => {
    const { user } = setup("/apps/plans?view=map");
    const server = await screen.findByRole("region", { name: "Home server" });
    await user.click(within(server).getByRole("button", { name: /^API/ }));
    const details = screen.getByRole("complementary", { name: "Details" });
    expect(within(details).getByRole("heading", { name: "API" })).toBeInTheDocument();
    expect(within(details).getByText("projects/api")).toBeInTheDocument();
    expect(within(details).getByText("npm run deploy")).toBeInTheDocument();
    await user.click(within(details).getByRole("button", { name: /Database/ }));
    expect(within(details).getByRole("heading", { name: "Database" })).toBeInTheDocument();
    expect(within(server).getByRole("button", { name: /^Database/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(server).getByRole("button", { name: /^API/ })).toHaveAttribute("data-state", "linked");
  });

  it("links a box to its plan", async () => {
    const { user } = setup("/apps/plans?view=map");
    await user.click(await screen.findByRole("button", { name: /^Garden app/ }));
    await user.click(screen.getByRole("link", { name: "2026-12-01-garden-watering" }));
    expect(
      await screen.findByRole("heading", { name: "Garden watering helper", level: 2 }),
    ).toBeInTheDocument();
  });

  it("a flow highlights its path step by step", async () => {
    const { user } = setup("/apps/plans?view=map");
    await user.selectOptions(await screen.findByLabelText("Show a flow"), "water-now");
    const flow = screen.getByRole("region", { name: "Flow: Water now" });
    const steps = within(flow).getAllByRole("button", { name: /→/ });
    expect(steps[0]).toHaveAttribute("aria-current", "step");
    const node = (name: RegExp) =>
      screen.getAllByRole("button", { name }).find((b) => b.classList.contains("pl-node"))!;
    expect(node(/^Owner/)).toHaveAttribute("data-state", "step");
    expect(node(/^Garden app/)).toHaveAttribute("data-state", "step");
    await user.click(within(flow).getByRole("button", { name: "Next step" }));
    expect(steps[1]).toHaveAttribute("aria-current", "step");
    expect(node(/^Owner/)).toHaveAttribute("data-state", "dim");
    expect(node(/^API/)).toHaveAttribute("data-state", "step");
  });

  it("explains map_not_ready and map_invalid", async () => {
    setup("/apps/plans?view=map", { map: "invalid" });
    expect(await screen.findByRole("alert")).toHaveTextContent("edge 3: unknown node 'x'");
  });

  it("map not ready", async () => {
    setup("/apps/plans?view=map", { map: "not_ready" });
    expect(await screen.findByRole("alert")).toHaveTextContent(/no system map yet/);
  });
});
