import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetReachability } from "@/api/client";
import LoopsQueueApp, { WorkViewScreen } from "./App";
import { sampleView } from "./fixture";
import { parseView } from "./view";

vi.mock("@/api/client", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  API_BASE: "",
}));

const health = { ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: ["loops"] };
const URL_VIEW = "/api/apps/loops/view";

function respond(map: Record<string, [number, unknown]>) {
  const fn = vi.fn().mockImplementation((url: string) => {
    const [status, body] = map[url] ?? [404, { error: "not_found" }];
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  resetReachability();
  vi.unstubAllGlobals();
});

describe("loops & queue", () => {
  it("shows each loop now: state, issue link, step tracker, needs-you and alerts", async () => {
    respond({ "/api/health": [200, health], [URL_VIEW]: [200, sampleView()] });
    render(<LoopsQueueApp />);
    const cardlens = await screen.findByRole("article", { name: "cardlens" });
    const c = within(cardlens);
    expect(c.getByText("Running")).toBeInTheDocument();
    expect(c.getByRole("link", { name: /344 Binder page/ })).toHaveAttribute(
      "href",
      "https://github.com/vekbui96/cardlens/issues/344",
    );
    const steps = c.getByRole("list", { name: "Run progress" });
    expect(within(steps).getAllByRole("listitem")).toHaveLength(10);
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent("Build + tests");
    expect(c.getByTestId("lq-run-status")).toHaveTextContent(/Step 4 of 10: Build \+ tests · 12 min elapsed/);
    expect(c.getByText(/351 Collection: sort by value change this week/)).toBeInTheDocument();
    expect(c.queryByTestId("lq-needs-ve")).toBeNull();

    const portfolio = within(screen.getByRole("article", { name: "portfolio" }));
    expect(portfolio.getByText("Idle")).toBeInTheDocument();
    expect(portfolio.getByTestId("lq-needs-ve")).toHaveTextContent("Needs you.");
    expect(portfolio.getByText(/Last run failed 1 h ago/)).toBeInTheDocument();
    expect(portfolio.getByRole("link", { name: /deploy could not be verified/ })).toBeInTheDocument();

    expect(screen.getByTestId("lq-budget")).toHaveTextContent("Budget normal · weekly 15%");
    expect(screen.getByText(/checks every/)).toHaveTextContent("15 s");
  });

  it("marks shadow mode instead of pretending jobs started", async () => {
    respond({ "/api/health": [200, health], [URL_VIEW]: [200, sampleView()] });
    render(<LoopsQueueApp />);
    expect(await screen.findByTestId("lq-shadow")).toHaveTextContent(
      "It would start: Refill proposals (portfolio).",
    );
    expect(screen.getByTestId("lq-mode")).toHaveTextContent("Shadow");
    const next = screen.getByTestId("lq-next");
    expect(next).toHaveTextContent("Shadow: dispatcher would start this");
    expect(next).toHaveTextContent("Refill proposals (portfolio)");
    const queued = within(screen.getByRole("region", { name: /^Queued/ }));
    expect(queued.getByText("waiting: one build per repo")).toBeInTheDocument();
    expect(queued.getByText(/^backing off until/)).toBeInTheDocument();
    const failed = within(screen.getByRole("region", { name: /^Failed/ }));
    expect(failed.getByText("Dead-letter")).toBeInTheDocument();
  });

  it("says next up in live mode and hides the board when the queue is off", () => {
    const now = Date.now();
    const { rerender } = render(<WorkViewScreen view={parseView(sampleView(now, "live"))} />);
    expect(screen.queryByTestId("lq-shadow")).toBeNull();
    expect(screen.getByTestId("lq-next")).toHaveTextContent("Next up");
    rerender(<WorkViewScreen view={parseView(sampleView(now, "off"))} />);
    expect(screen.getByTestId("lq-queue-off")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /^Queued/ })).toBeNull();
  });

  it("lists recent runs and events, and expands the feed", async () => {
    const now = Date.now();
    const raw = sampleView(now);
    const events = Array.from({ length: 20 }, (_, i) => ({
      ts: new Date(now - i * 60_000).toISOString(),
      source: "loop",
      type: "step",
      repo: "vekbui96/cardlens",
      issue: 344,
      detail: `event ${i}`,
    }));
    render(<WorkViewScreen view={parseView({ ...raw, events })} />);
    const runs = within(screen.getByRole("table"));
    expect(runs.getAllByRole("row")).toHaveLength(7);
    expect(runs.getByText("Rolled back")).toBeInTheDocument();
    expect(runs.getByText("Opus 5.5")).toBeInTheDocument();
    expect(runs.getByText("$2.40")).toBeInTheDocument();
    expect(runs.getByText("1h 20m")).toBeInTheDocument();
    // A watchdog kill reads as a failure, with the step as sent.
    expect(runs.getByText("Killed at step ci").closest(".lq-outcome")).toHaveAttribute("data-tone", "bad");
    // Who approved each build; the ops hub's auto-approval is never shown as Ve's.
    const tags = runs.getAllByTestId("lq-approval");
    expect(tags.map((t) => t.textContent)).toEqual([
      "Approval: auto (no objection)",
      "Approval: you",
      "Approval: policy",
    ]);
    expect(tags[0]).toHaveAttribute("title", expect.stringMatching(/not by you/));
    const cardlens = within(screen.getByRole("article", { name: "cardlens" }));
    expect(cardlens.getByTestId("lq-approval")).toHaveTextContent("policy");
    expect(screen.getByText("event 11")).toBeInTheDocument();
    expect(screen.queryByText("event 12")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Show all 20" }));
    expect(screen.getByText("event 19")).toBeInTheDocument();
  });

  it("warns when the view is stale", () => {
    const raw = sampleView(Date.now() - 30 * 60_000);
    render(<WorkViewScreen view={parseView(raw)} />);
    expect(screen.getByTestId("lq-stale")).toHaveTextContent("Out of date.");
  });

  it("explains a missing view quietly", async () => {
    respond({ "/api/health": [200, health], [URL_VIEW]: [200, { schema: 1, missing: true }] });
    render(<LoopsQueueApp />);
    expect(await screen.findByTestId("lq-missing")).toHaveTextContent("hasn't written the work view yet");
    expect(screen.getByRole("button", { name: "Check now" })).toBeInTheDocument();
  });

  it("says an unreadable view will be retried", async () => {
    respond({ "/api/health": [200, health], [URL_VIEW]: [503, { ok: false, error: "view_not_ready" }] });
    render(<LoopsQueueApp />);
    expect(await screen.findByTestId("lq-error")).toHaveTextContent("can't be read right now");
  });

  it("trusts the API's stale flag", () => {
    render(<WorkViewScreen view={parseView({ ...sampleView(), stale: true })} />);
    expect(screen.getByTestId("lq-stale")).toBeInTheDocument();
  });

  it("explains a view it cannot read", async () => {
    respond({ "/api/health": [200, health], [URL_VIEW]: [200, { schema: 9 }] });
    render(<LoopsQueueApp />);
    expect(await screen.findByTestId("lq-error")).toHaveTextContent("couldn't be read");
  });
});
