import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileProvider } from "@/profiles/useProfile";
import { AppRoutes } from "./AppRoutes";

/**
 * The public build's routes (tests run with COMMONS_TARGET unset = public). The private
 * homepage's own tests are in hand/. build/check-dist.test.ts checks the build-time gate,
 * and check-dist the built files.
 */
const Where = () => <output data-testid="where">{useLocation().pathname}</output>;
const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ProfileProvider>
        <AppRoutes />
        <Where />
      </ProfileProvider>
    </MemoryRouter>,
  );
const where = () => screen.getByTestId("where").textContent;

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

describe("public routes", () => {
  it("/ is the guest's hand of public apps, with nothing of the private homepage", () => {
    at("/");
    expect(screen.getByRole("heading", { level: 1, name: "Commons" })).toBeInTheDocument();
    const hand = within(screen.getByRole("list", { name: "Apps and pages" }));
    expect(hand.getAllByRole("link").length).toBeGreaterThan(0);
    expect(screen.queryByText(/waiting on you/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Find" })).not.toBeInTheDocument();
  });

  it.each(["/tab/public", "/tab/private", "/tab/nope", "/tab/public/x"])(
    "an old tab bookmark (%s) opens the homepage",
    (path) => {
      at(path);
      expect(where()).toBe("/");
      expect(screen.getByRole("list", { name: "Apps and pages" })).toBeInTheDocument();
    },
  );

  it("/all does not exist", () => {
    at("/all");
    expect(screen.getByRole("link", { name: "Back to Commons" })).toBeInTheDocument();
  });
});
