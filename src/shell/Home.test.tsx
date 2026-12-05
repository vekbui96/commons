import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AppRoutes } from "./AppRoutes";
import { AppHost } from "./AppHost";
import { Home } from "./Home";
import { listedApps, type RegisteredApp } from "@/registry/registry";
import { availableTabs, tabRegistry } from "@/tabs/registry";
import { defineTab, type PanelViewProps, type TabDefinition } from "@/tabs/types";
import { ProfileProvider } from "@/profiles/useProfile";
import { PROFILE_STORAGE_KEY } from "@/profiles/storage";
import { setListEnd } from "@/ui";

const future = { v7_startTransition: true, v7_relativeSplatPath: true } as const;

function Where() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="where">{location.pathname}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
    </>
  );
}

/** The public site, as a guest or (with `profile`) a remembered visitor. */
function renderAt(path: string, { profile }: { profile?: string } = {}) {
  if (profile) localStorage.setItem(PROFILE_STORAGE_KEY, profile);
  return render(
    <MemoryRouter initialEntries={[path]} future={future}>
      <ProfileProvider>
        <AppRoutes />
        <Where />
      </ProfileProvider>
    </MemoryRouter>,
  );
}

/** A private-site homepage with given tabs and apps, plus the app route. */
function renderSite(path: string, tabs: TabDefinition[], apps: RegisteredApp[] = listedApps()) {
  return render(
    <MemoryRouter initialEntries={[path]} future={future}>
      <ProfileProvider enabled={false}>
        <Routes>
          <Route path="/" element={<Home tabs={tabs} apps={apps} />} />
          <Route path="/tab/:tabId" element={<Home tabs={tabs} apps={apps} />} />
          <Route path="/tab/:tabId/:sub" element={<Home tabs={tabs} apps={apps} />} />
          <Route path="/apps/:id" element={<AppHost />} />
        </Routes>
        <Where />
      </ProfileProvider>
    </MemoryRouter>,
  );
}

const secret: RegisteredApp = {
  folder: "secret",
  load: () => Promise.resolve({ default: () => null }),
  manifest: {
    id: "secret",
    name: "Secret thing",
    description: "Hidden.",
    icon: "S",
    kind: "internal",
    visibility: "private",
  },
};
const privateTabs = availableTabs(tabRegistry, "private");
// A non-default tab that lists Units, to check "← Commons" returns to it.
const tools = defineTab({
  id: "tools",
  label: "Tools",
  icon: "grid",
  kind: "apps",
  filter: { appVisibility: "public" },
  order: 30,
  visibility: "private",
});

const where = () => screen.getByTestId("where").textContent;
const selectedTab = () => screen.getByRole("tab", { selected: true });

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("homepage", () => {
  it("names Commons in the h1 pill and shows the Guest avatar on the public site", () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1, name: "Commons" })).toBeInTheDocument();
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("renders its header through the shared SiteHeader, keeping the home-header hook", () => {
    const { container } = renderAt("/");
    const header = container.querySelector("header");
    expect(header).toHaveClass("ui-header", "home-header");
    const bar = header?.querySelector(".ui-header__bar");
    expect(bar).not.toBeNull();
    const pill = within(bar as HTMLElement).getByRole("link", { name: "Commons" });
    expect(pill).toHaveClass("ui-header__pill");
    expect(pill.closest("h1")).not.toBeNull();
    expect(
      within(bar as HTMLElement)
        .getByText("Guest")
        .closest(".ui-header__end"),
    ).not.toBeNull();
    // The tab carousel is the header's second row.
    expect(header?.querySelector(".ui-header__inner > .tabs")).not.toBeNull();
  });

  it("has no link to the source repo", () => {
    renderAt("/", { profile: "tammy" });
    expect(screen.queryByText(/Source on GitHub/)).not.toBeInTheDocument();
    for (const link of screen.queryAllByRole("link"))
      expect(link.getAttribute("href") ?? "").not.toMatch(/github\.com/);
  });

  it("selects the Public tab by default and shows a guest only Portfolio", () => {
    renderAt("/");
    expect(screen.getAllByRole("tab")).toHaveLength(1);
    expect(selectedTab()).toHaveAccessibleName("Public");
    const panel = screen.getByRole("tabpanel", { name: "Public" });
    const list = within(panel).getByRole("list", { name: /Public/ });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Portfolio");
  });

  it("shows Tammy Portfolio, Units, CardLens and Server map", () => {
    renderAt("/", { profile: "tammy" });
    expect(screen.getByRole("button", { name: "Tammy" })).toBeInTheDocument();
    const list = within(screen.getByRole("tabpanel", { name: "Public" })).getByRole("list", {
      name: /Public/,
    });
    const names = within(list)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(names).toHaveLength(4);
    for (const name of ["CardLens", "Portfolio", "Units", "Server map"])
      expect(names.some((text) => text?.includes(name))).toBe(true);
  });

  it("links external apps out in a new tab", () => {
    renderAt("/", { profile: "tammy" });
    const cardlens = screen.getByRole("link", { name: /CardLens/ });
    expect(cardlens).toHaveAttribute("href", "https://vekbui96.github.io/cardlens/");
    expect(cardlens).toHaveAttribute("target", "_blank");
    expect(cardlens).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByRole("link", { name: /Portfolio/ })).toHaveAttribute(
      "href",
      "https://vekbui96.github.io/solid-website/",
    );
  });

  it("opens an internal app on its own route", async () => {
    renderAt("/", { profile: "tammy" });
    await userEvent.click(screen.getByRole("link", { name: /Units/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Units" })).toBeInTheDocument();
    // The lazy App.tsx has loaded and converts: 1 km = 0.6214 mi.
    expect(await screen.findByTestId("units-result")).toHaveTextContent("0.6214");
  });

  it("falls back to the default tab for unknown ids, and fixes the URL", () => {
    renderAt("/tab/nope");
    expect(selectedTab()).toHaveAccessibleName("Public");
    expect(where()).toBe("/");
  });

  it("has no Private tab on the public site, even by URL", () => {
    renderAt("/tab/private");
    expect(screen.queryByRole("tab", { name: "Private" })).not.toBeInTheDocument();
    expect(selectedTab()).toHaveAccessibleName("Public");
    expect(where()).toBe("/");
  });

  it("shows a not-found page for unknown apps", () => {
    renderAt("/apps/does-not-exist");
    expect(screen.getByRole("heading", { name: "Not here" })).toBeInTheDocument();
    expect(screen.getByText("There is no app at this address.")).toBeInTheDocument();
  });

  it("gates a deep link to an app outside the profile, with a hint", () => {
    renderAt("/apps/units");
    expect(screen.getByRole("heading", { name: "Not here" })).toBeInTheDocument();
    expect(screen.getByText("Not in your view; tap Guest to switch.")).toBeInTheDocument();
    expect(screen.queryByTestId("units-result")).not.toBeInTheDocument();
  });

  it("opens the same deep link for a profile that has the app", async () => {
    renderAt("/apps/units", { profile: "tammy" });
    expect(await screen.findByRole("heading", { level: 1, name: "Units" })).toBeInTheDocument();
  });

  it("applies ?profile= from the hash route and strips it", async () => {
    renderAt("/apps/units?profile=Tammy");
    expect(await screen.findByRole("heading", { level: 1, name: "Units" })).toBeInTheDocument();
    expect(localStorage.getItem(PROFILE_STORAGE_KEY)).toBe("tammy");
  });
});

describe("homepage list end (a build module's last row)", () => {
  afterEach(() => setListEnd(null));

  it("adds no extra row unless a build module sets one (the public build never does)", () => {
    renderSite("/tab/private", privateTabs, [...listedApps(), secret]);
    const list = within(screen.getByRole("tabpanel")).getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByText(/Propose/)).not.toBeInTheDocument();
  });

  it("puts the row last in each apps tab, with that tab's visibility, even in an empty tab", async () => {
    setListEnd(({ visibility }) => <li>Extra row for {visibility}</li>);
    renderSite("/tab/private", privateTabs, [...listedApps(), secret]);
    const items = within(within(screen.getByRole("tabpanel")).getByRole("list")).getAllByRole("listitem");
    expect(items.at(-1)).toHaveTextContent("Extra row for private");
    await userEvent.click(screen.getByRole("tab", { name: "Public" }));
    const publicItems = within(within(screen.getByRole("tabpanel")).getByRole("list")).getAllByRole(
      "listitem",
    );
    expect(publicItems.at(-1)).toHaveTextContent("Extra row for public");
    cleanup();
    renderSite("/tab/private", privateTabs, listedApps());
    expect(screen.queryByText("Nothing here yet.")).not.toBeInTheDocument();
    expect(screen.getByText("Extra row for private")).toBeInTheDocument();
  });
});

describe("homepage tabs (private site)", () => {
  it("switches tabs through the URL, scrolls to the top, and back works", async () => {
    renderSite("/", privateTabs, [...listedApps(), secret]);
    expect(selectedTab()).toHaveAccessibleName("Public");
    expect(screen.queryByRole("link", { name: /Secret thing/ })).not.toBeInTheDocument();

    const scrollTo = vi.mocked(window.scrollTo);
    scrollTo.mockClear();
    await userEvent.click(screen.getByRole("tab", { name: "Private" }));
    expect(where()).toBe("/tab/private");
    expect(selectedTab()).toHaveAccessibleName("Private");
    expect(screen.getByRole("link", { name: /Secret thing/ })).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);

    await userEvent.click(screen.getByRole("button", { name: "Browser back" }));
    expect(where()).toBe("/");
    expect(selectedTab()).toHaveAccessibleName("Public");
  });

  it("opens /tab/<id> directly", () => {
    renderSite("/tab/private", privateTabs, [...listedApps(), secret]);
    expect(selectedTab()).toHaveAccessibleName("Private");
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("Private");
  });

  it("returns to the tab the app was opened from (← Commons and Esc)", async () => {
    renderSite("/tab/tools", [...privateTabs, tools]);
    expect(selectedTab()).toHaveAccessibleName("Tools");

    await userEvent.click(screen.getByRole("link", { name: /Units/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Units" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: /Commons/ }));
    expect(where()).toBe("/tab/tools");
    expect(selectedTab()).toHaveAccessibleName("Tools");

    await userEvent.click(screen.getByRole("link", { name: /Units/ }));
    await screen.findByRole("heading", { level: 1, name: "Units" });
    await userEvent.keyboard("{Escape}");
    expect(where()).toBe("/tab/tools");
  });

  it("sends a deep-linked app back to the default tab", async () => {
    renderSite("/apps/units", privateTabs);
    await screen.findByRole("heading", { level: 1, name: "Units" });
    await userEvent.click(screen.getByRole("link", { name: /Commons/ }));
    expect(where()).toBe("/");
  });

  it("renders a page tab's app inside the tab", async () => {
    const page = defineTab({
      id: "units-page",
      label: "Convert",
      icon: "page",
      kind: "page",
      app: "units",
      order: 40,
      visibility: "public",
    });
    renderSite("/tab/units-page", [...privateTabs, page]);
    expect(selectedTab()).toHaveAccessibleName("Convert");
    expect(await screen.findByTestId("units-result")).toHaveTextContent("0.6214");
    // No app bar inside a tab.
    expect(screen.getAllByRole("link", { name: "Commons" })).toHaveLength(1);
  });

  it("gives a full-width panel tab (Ops) the wide layout, and only that tab", async () => {
    const user = userEvent.setup();
    const { container } = renderSite("/tab/ops", privateTabs);
    const home = container.querySelector(".home");
    expect(selectedTab()).toHaveAccessibleName("Ops");
    expect(home).toHaveAttribute("data-width", "full");
    await user.click(screen.getByRole("tab", { name: "Profiles" }));
    expect(home).not.toHaveAttribute("data-width");
  });

  describe("panel sub-routes", () => {
    // A panel that shows its sub-route and can ask for another one.
    function SubView({ sub, onSubChange }: PanelViewProps) {
      return (
        <>
          <output data-testid="sub">{sub ?? "(none)"}</output>
          <button type="button" onClick={() => onSubChange?.("queue")}>
            To queue
          </button>
          <button type="button" onClick={() => onSubChange?.(undefined)}>
            To top
          </button>
        </>
      );
    }
    const views = defineTab({
      id: "views",
      label: "Views",
      icon: "pulse",
      kind: "panel",
      load: () => Promise.resolve({ default: SubView }),
      subroutes: true,
      order: 60,
      visibility: "private",
    });
    const plain = defineTab({ ...views, id: "plain", label: "Plain", subroutes: false, order: 61 });

    it("passes #/tab/<id>/<sub> to a panel that opted in", async () => {
      renderSite("/tab/views/needs", [...privateTabs, views]);
      expect(selectedTab()).toHaveAccessibleName("Views");
      expect(await screen.findByTestId("sub")).toHaveTextContent("needs");
      expect(where()).toBe("/tab/views/needs");
    });

    it("pushes the panel's sub-route changes, so Back returns", async () => {
      const user = userEvent.setup();
      renderSite("/tab/views", [...privateTabs, views]);
      expect(await screen.findByTestId("sub")).toHaveTextContent("(none)");
      await user.click(screen.getByRole("button", { name: "To queue" }));
      expect(where()).toBe("/tab/views/queue");
      expect(screen.getByTestId("sub")).toHaveTextContent("queue");
      // The same sub-route again adds no history entry: Back leaves it at once.
      await user.click(screen.getByRole("button", { name: "To queue" }));
      await user.click(screen.getByRole("button", { name: "Browser back" }));
      expect(where()).toBe("/tab/views");
      expect(screen.getByTestId("sub")).toHaveTextContent("(none)");
    });

    it("keeps the panel mounted across sub-route changes", async () => {
      const user = userEvent.setup();
      renderSite("/tab/views/needs", [...privateTabs, views]);
      const before = await screen.findByTestId("sub");
      await user.click(screen.getByRole("button", { name: "To top" }));
      expect(where()).toBe("/tab/views");
      expect(screen.getByTestId("sub")).toBe(before);
    });

    it("redirects a sub-route on a tab without sub-routes, or a bad one, to the tab", async () => {
      renderSite("/tab/plain/needs", [...privateTabs, views, plain]);
      expect(where()).toBe("/tab/plain");
      expect(await screen.findByTestId("sub")).toHaveTextContent("(none)");
      cleanup();
      renderSite("/tab/views/Not%20Ok", [...privateTabs, views]);
      expect(where()).toBe("/tab/views");
      cleanup();
      renderSite("/tab/private/needs", privateTabs);
      expect(where()).toBe("/tab/private");
    });

    it("opens /tab/ops/<view> on the Ops tab", () => {
      renderSite("/tab/ops/needs", privateTabs);
      expect(selectedTab()).toHaveAccessibleName("Ops");
      expect(where()).toBe("/tab/ops/needs");
    });

    it("the app routes accept /tab/<id>/<sub>", () => {
      renderAt("/tab/public/x");
      // The public tab has no sub-routes: back to its own route (the default tab, /).
      expect(where()).toBe("/");
    });
  });

  it("shows the Profiles editor as a tab on the private site", async () => {
    renderSite("/tab/profiles", privateTabs);
    expect(selectedTab()).toHaveAccessibleName("Profiles");
    // The editor needs the API; with none in tests it asks for Tailscale.
    expect(await screen.findByTestId("needs-api")).toHaveTextContent("Connect to Tailscale");
  });
});
