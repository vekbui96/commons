import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router";
import { PROFILE_STORAGE_KEY } from "@/profiles/storage";
import { ProfileProvider } from "@/profiles/useProfile";
import { AppRoutes } from "../AppRoutes";

const Where = () => <output data-testid="where">{useLocation().pathname}</output>;
const where = () => screen.getByTestId("where").textContent;

/** The public site, as a guest or (with `profile`) a remembered visitor. */
function renderAt(path: string, { profile }: { profile?: string } = {}) {
  if (profile) localStorage.setItem(PROFILE_STORAGE_KEY, profile);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ProfileProvider>
        <AppRoutes />
        <Where />
      </ProfileProvider>
    </MemoryRouter>,
  );
}

const hand = () => within(screen.getByRole("list", { name: "Apps and pages" }));
const names = () =>
  hand()
    .getAllByRole("link")
    .map((a) => a.querySelector(".ui-playcard__title")?.textContent);

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("the public homepage", () => {
  it("says what the place is, who is visiting, and offers the theme switch", () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1, name: "Commons" })).toBeInTheDocument();
    expect(screen.getByText("Things I build, and how I build them")).toBeInTheDocument();
    expect(screen.getByText("I'm Ve Bui.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Guest" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Theme" })).toBeInTheDocument();
  });

  it("shows only the visitor's apps, with Portfolio on top", () => {
    renderAt("/", { profile: "tammy" });
    expect(screen.getByRole("button", { name: "Tammy" })).toBeInTheDocument();
    expect(names()).toEqual(["Units", "CardLens", "Server map", "Portfolio"]);
  });

  it("applies a ?profile= link to the hand", async () => {
    renderAt("/?profile=recruiter");
    await waitFor(() => expect(names()).toContain("Agentic Workflow"));
    expect(localStorage.getItem(PROFILE_STORAGE_KEY)).toBe("recruiter");
  });

  it("links to the real pages: apps here, sites elsewhere in a new tab, never the source", () => {
    renderAt("/", { profile: "tammy" });
    expect(hand().getByRole("link", { name: /Units/ })).toHaveAttribute("href", "/apps/units");
    const site = hand().getByRole("link", { name: /Portfolio/ });
    expect(site).toHaveAttribute("href", "https://vekbui96.github.io/solid-website/");
    expect(site).toHaveAttribute("target", "_blank");
    expect(site).toHaveAccessibleName(/opens in a new tab/);
    for (const link of screen.getAllByRole("link"))
      expect(link.getAttribute("href") ?? "").not.toMatch(/github\.com/);
  });

  it("opens an app from the keyboard, and Commons leads back", async () => {
    const user = userEvent.setup();
    renderAt("/", { profile: "tammy" });
    hand().getAllByRole("link")[0]!.focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByTestId("units-result")).toHaveTextContent("0.6214");
    await user.click(screen.getByRole("link", { name: /Commons/ }));
    expect(where()).toBe("/");
  });
});

describe("direct links on the public site", () => {
  it("opens an app in the visitor's profile", async () => {
    renderAt("/apps/units", { profile: "tammy" });
    expect(await screen.findByRole("heading", { level: 1, name: "Units" })).toBeInTheDocument();
  });

  it("applies ?profile= from the hash route and strips it", async () => {
    renderAt("/apps/units?profile=Tammy");
    expect(await screen.findByRole("heading", { level: 1, name: "Units" })).toBeInTheDocument();
    expect(localStorage.getItem(PROFILE_STORAGE_KEY)).toBe("tammy");
  });

  it("keeps ?profile= on an old tab link", async () => {
    renderAt("/tab/public?profile=recruiter");
    await waitFor(() => expect(names()).toContain("Agentic Workflow"));
    expect(localStorage.getItem(PROFILE_STORAGE_KEY)).toBe("recruiter");
  });

  it("gates an app outside the profile, with a hint", () => {
    renderAt("/apps/units");
    expect(screen.getByRole("heading", { name: "Not here" })).toBeInTheDocument();
    expect(screen.getByText("Not in your view; tap Guest to switch.")).toBeInTheDocument();
    expect(screen.queryByTestId("units-result")).not.toBeInTheDocument();
  });

  it("switches the view from there, which opens the app", async () => {
    const user = userEvent.setup();
    renderAt("/apps/units");
    await user.click(screen.getByRole("button", { name: "Guest" }));
    await user.type(await screen.findByRole("textbox"), "Tammy");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Units" })).toBeInTheDocument();
    expect(where()).toBe("/apps/units");
  });

  it("shows a not-found page for unknown apps", () => {
    renderAt("/apps/does-not-exist");
    expect(screen.getByText("There is no app at this address.")).toBeInTheDocument();
  });
});
