import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetReachability } from "@/api/client";
import ServerMapApp from "./App";
import { FIXTURE_GENERATED_AT, sampleMap } from "./fixture";

vi.mock("@/api/client", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  API_BASE: "",
}));

const health = { ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: ["server-map"] };
const URL_MAP = "/api/apps/server-map/architecture";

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
  vi.useRealTimers();
});

function freshMap(minutesOld = 4) {
  const generatedAt = new Date(Date.now() - minutesOld * 60_000).toISOString();
  return { ...sampleMap, generatedAt };
}

describe("server map", () => {
  it("lays the live map out like the public one: legend, internet row, tunnel, zones", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    render(<ServerMapApp />);
    const legend = await screen.findByLabelText("Zones");
    for (const zone of ["Public front doors", "My devices only", "The server itself"]) {
      expect(within(legend).getByText(zone)).toBeInTheDocument();
    }
    const web = screen.getByRole("region", { name: /On the internet/ });
    expect(within(web).getByRole("button", { name: /CardLens web app/ })).toBeInTheDocument();
    expect(screen.getByText(/Secure tunnel \(Tailscale Funnel\) · 3 public routes/)).toBeInTheDocument();

    const pub = screen.getByRole("region", { name: /^Public front doors/ });
    expect(within(pub).getByRole("button", { name: /CardLens API OK/ })).toBeInTheDocument();
    expect(within(pub).getByText("127.0.0.1:8787")).toBeInTheDocument();
    expect(within(pub).getByText("127.0.0.1:8080")).toBeInTheDocument();
    const priv = screen.getByRole("region", { name: /^My devices only/ });
    expect(within(priv).getByRole("button", { name: /Commons API OK/ })).toBeInTheDocument();
    expect(within(priv).getByText("Serve :8445")).toBeInTheDocument();
    const inside = screen.getByRole("region", { name: /^The server itself/ });
    expect(within(inside).getByRole("button", { name: /ollama Disabled/ })).toBeInTheDocument();
    expect(within(inside).getByRole("button", { name: /Card recognition OK/ })).toBeInTheDocument();
    expect(within(inside).getByRole("button", { name: /Mault \(Docker\) Warning/ })).toBeInTheDocument();
    expect(screen.queryByTestId("sm-unplaced")).toBeNull();

    expect(screen.getByText("4 min ago")).toBeInTheDocument();
    expect(screen.queryByTestId("sm-stale")).toBeNull();
    expect(screen.getByTestId("sm-drift-badge")).toHaveTextContent("3 drift");
    expect(screen.getByTestId("sm-sources")).toHaveTextContent("tailscale (timed out)");
  });

  it("shows talks-to links, expands details on tap and jumps to a neighbour", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    const user = userEvent.setup();
    render(<ServerMapApp />);
    const toggle = await screen.findByRole("button", { name: /CardLens API OK/ });
    const item = toggle.closest("li")!;
    expect(
      within(item as HTMLElement).getByText(/Card recognition, Mault \(Docker\), CardLens collection/),
    ).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const more = within(item as HTMLElement);
    expect(more.getByText(/Why here:/).parentElement).toHaveTextContent(
      "The Funnel route CardLens API (Funnel) / forwards to it.",
    );
    expect(more.getByRole("list", { name: "Hub checks" })).toHaveTextContent("port:8787 ok");
    expect(more.getByRole("link", { name: /GitHub/ })).toHaveAttribute(
      "href",
      "https://github.com/example/cardlens",
    );

    await user.click(more.getByRole("button", { name: /card recognition → Card recognition/ }));
    const target = screen.getByRole("button", { name: /^Card recognition OK/ });
    expect(target).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps repos and tasks out of the host box, in their own sections", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    render(<ServerMapApp />);
    const host = await screen.findByRole("region", { name: /^Home server/ });
    expect(within(host).queryByRole("button", { name: /^cardlens-live/ })).toBeNull();
    expect(within(host).queryByRole("button", { name: /^CardLens local backup/ })).toBeNull();
    // A task that listens behind a serve route still shows where it is reached.
    expect(within(host).getByRole("button", { name: /^Ops center buttons OK/ })).toBeInTheDocument();

    const repos = screen.getByTestId("sm-repos");
    const behind = within(repos).getByRole("button", { name: /^solid-website 7 commits behind/ });
    expect(within(behind.closest("li")!).getByText("Uncommitted changes")).toBeInTheDocument();
    const live = within(repos)
      .getByRole("button", { name: /^cardlens-live In sync/ })
      .closest("li")!;
    expect(within(live).getByText("Live copy")).toBeInTheDocument();
    expect(within(live).getByRole("list", { name: "Run by" })).toHaveTextContent("CardLens API");
    const own = within(repos)
      .getByRole("button", { name: /^recognition \(live\)/ })
      .closest("li")!;
    expect(within(own).getByText("Its own live directory")).toBeInTheDocument();
    expect(
      within(repos).getByRole("button", { name: /^commons-api \(live\) Deployed copy/ }),
    ).toBeInTheDocument();

    const tasks = screen.getByTestId("sm-tasks");
    for (const group of ["Backups", "Ops hub", "Innovation loops", "AI runner", "Other"]) {
      expect(within(tasks).getByRole("heading", { name: new RegExp(`^${group}`) })).toBeInTheDocument();
    }
    const backup = within(tasks)
      .getByRole("button", { name: /^CardLens local backup Last run OK/ })
      .closest("li")!;
    expect(within(backup).getByText("Daily 02:00 + boot")).toBeInTheDocument();
    expect(within(backup).getByText("ServiceAccount")).toBeInTheDocument();
    expect(within(backup).getByRole("list", { name: "Acts on" })).toHaveTextContent("CardLens collection");
    expect(
      within(tasks).getByRole("button", { name: /^Palworld server Disabled on purpose/ }),
    ).toBeInTheDocument();
    expect(
      within(tasks).getByRole("button", { name: /^Ops-hub loop Disabled on purpose/ }),
    ).toBeInTheDocument();
    expect(
      within(tasks).getByRole("button", { name: /^Loop approval watcher Last run failed/ }),
    ).toBeInTheDocument();
  });

  it("links service cards to their repo and the tasks that touch them", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    const user = userEvent.setup();
    render(<ServerMapApp />);
    const toggle = await screen.findByRole("button", { name: /^CardLens API OK/ });
    const card = toggle.closest("li")!;
    expect(within(card).getByText("Deployed from cardlens")).toBeInTheDocument();
    await user.click(toggle);
    expect(within(card).getByRole("list", { name: "Touched by" })).toHaveTextContent(
      "CardLens loop deploy (elevated)",
    );
    await user.click(within(within(card).getByRole("list", { name: "Deployed from" })).getByRole("button"));
    expect(screen.getByRole("button", { name: /^cardlens In sync/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("drops non-https links from the details", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    const user = userEvent.setup();
    render(<ServerMapApp />);
    const toggle = await screen.findByRole("button", { name: /^Commons database OK/ });
    await user.click(toggle);
    expect(within(toggle.closest("li") as HTMLElement).queryByRole("link")).toBeNull();
  });

  it("lists drift items and jumps to the node", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    const user = userEvent.setup();
    render(<ServerMapApp />);
    await user.click(await screen.findByTestId("sm-drift-badge"));
    await user.click(
      screen.getByRole("button", { name: "Scheduled task commons-api-backup is not in the registry" }),
    );
    expect(screen.getByRole("button", { name: /^commons-api-backup Last run OK/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("filters by project", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    const user = userEvent.setup();
    render(<ServerMapApp />);
    await user.selectOptions(await screen.findByLabelText("Project"), "hub");
    expect(screen.queryByRole("button", { name: /^CardLens API/ })).toBeNull();
    expect(screen.getByRole("button", { name: /^Ops center buttons OK/ })).toBeInTheDocument();
  });

  it("keeps the last good map when a refresh fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetch = respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    render(<ServerMapApp />);
    await screen.findByRole("button", { name: /CardLens API OK/ });
    fetch.mockImplementation((url: string) =>
      Promise.resolve(
        url === URL_MAP
          ? new Response(JSON.stringify({ error: "map_not_ready" }), { status: 503 })
          : new Response(JSON.stringify(health), { status: 200 }),
      ),
    );
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(await screen.findByTestId("sm-failed")).toHaveTextContent("The last refresh failed");
    expect(screen.getByRole("button", { name: /CardLens API OK/ })).toBeInTheDocument();
  });

  it("warns when the map is over 30 minutes old", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap(45)] });
    render(<ServerMapApp />);
    expect(await screen.findByTestId("sm-stale")).toHaveTextContent("45 min old");
  });

  it("explains a map the hub has not written yet", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [503, { error: "map_not_ready" }] });
    render(<ServerMapApp />);
    expect(await screen.findByTestId("sm-error")).toHaveTextContent(
      "The hub hasn't written the map yet; it updates every 15 minutes.",
    );
  });

  it("explains an invalid map and identity errors", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [502, { error: "map_invalid" }] });
    const first = render(<ServerMapApp />);
    expect(await screen.findByTestId("sm-error")).toHaveTextContent(/couldn't be read/);
    first.unmount();
    resetReachability();

    respond({ "/api/health": [200, health], [URL_MAP]: [403, { error: "self_request" }] });
    render(<ServerMapApp />);
    expect(await screen.findByTestId("sm-error")).toHaveTextContent(/server-pc itself/);
  });

  it("treats a body of the wrong shape as invalid", async () => {
    respond({ "/api/health": [200, health], [URL_MAP]: [200, { schema: 2 }] });
    render(<ServerMapApp />);
    expect(await screen.findByTestId("sm-error")).toHaveTextContent(/couldn't be read/);
  });

  it("is quiet off the tailnet", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    render(<ServerMapApp />);
    expect(await screen.findByText("Connect to Tailscale to use this.")).toBeInTheDocument();
  });

  it("refetches every minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetch = respond({ "/api/health": [200, health], [URL_MAP]: [200, freshMap()] });
    render(<ServerMapApp />);
    await screen.findByRole("button", { name: /CardLens API OK/ });
    const calls = () => fetch.mock.calls.filter(([url]) => url === URL_MAP).length;
    expect(calls()).toBe(1);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(calls()).toBe(2);
  });

  it("keeps the fixture timestamp parseable", () => {
    expect(Number.isNaN(Date.parse(FIXTURE_GENERATED_AT))).toBe(false);
  });
});
