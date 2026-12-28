import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router";
import { AppFrame } from "./AppFrame";
import { PageFrame } from "./PageFrame";

const Where = () => <output data-testid="where">{useLocation().pathname}</output>;
const sheet = () => document.querySelector(".frame-sheet");

function renderFrame(entry = "/apps/units") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/" element={<Link to="/apps/units">Open</Link>} />
        <Route
          path="/apps/units"
          element={
            <AppFrame appId="units" title="Units" description="Quick conversions.">
              <input aria-label="Value" />
            </AppFrame>
          }
        />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
}

let scrollTo: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

describe("AppFrame", () => {
  it("shows one h1, the app's line, its card as decoration and the way back", () => {
    renderFrame();
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Units"]);
    expect(screen.getByText("Quick conversions.")).toBeVisible();
    expect(document.querySelector(".frame .ui-playcard")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("link", { name: "Commons" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("main")).toContainElement(screen.getByRole("textbox"));
  });

  it("reads on card stock in light and on the dark table in dark, and follows a change", async () => {
    document.documentElement.setAttribute("data-theme", "light");
    renderFrame();
    expect(sheet()).toHaveAttribute("data-theme", "playing-card");
    await act(async () => document.documentElement.setAttribute("data-theme", "dark"));
    expect(sheet()).toHaveAttribute("data-theme", "table");
  });

  it("goes back on Esc, but only leaves a text field first", async () => {
    const user = userEvent.setup();
    renderFrame();
    await user.click(screen.getByRole("textbox"));
    await user.keyboard("{Escape}");
    expect(screen.getByTestId("where")).toHaveTextContent("/apps/units");
    await user.keyboard("{Escape}");
    expect(screen.getByTestId("where").textContent).toBe("/");
  });

  it("starts at the top when opened from a link, and leaves a direct visit or Back alone", async () => {
    renderFrame();
    expect(scrollTo).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("link", { name: "Commons" }));
    await userEvent.click(screen.getByRole("link", { name: "Open" }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

describe("PageFrame", () => {
  afterEach(() => vi.unstubAllEnvs());
  const page = (appId = "units", title = "Units") =>
    render(
      <MemoryRouter>
        <PageFrame appId={appId} title={title}>
          Body
        </PageFrame>
      </MemoryRouter>,
    ).container;

  it("is the homepage's look on the public site", () => {
    vi.stubEnv("COMMONS_TARGET", "public");
    expect(page().querySelector(".frame")).not.toBeNull();
  });

  it("is the plain shell on the private site", () => {
    vi.stubEnv("COMMONS_TARGET", "private");
    const container = page();
    expect(container.querySelector(".ui-shell")).not.toBeNull();
    expect(container.querySelector(".frame")).toBeNull();
  });

  it("heads Agentic Workflow with its short name on the public site only; other apps keep theirs", () => {
    vi.stubEnv("COMMONS_TARGET", "public");
    const long = "Agentic Workflow: How My Agents Ship";
    expect(page("agent-loops", long).querySelector("h1")).toHaveTextContent(/^Agentic Workflow$/);
    expect(page("riftbound", "Riftbound Matchup Companion").querySelector("h1")).toHaveTextContent(
      "Riftbound Matchup Companion",
    );
    vi.stubEnv("COMMONS_TARGET", "private");
    expect(page("agent-loops", long).querySelector("h1")).toHaveTextContent(long);
  });
});
