import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileProvider } from "@/profiles/useProfile";
import { AppRoutes } from "./AppRoutes";

/**
 * The public build's routes (tests run with COMMONS_TARGET unset = public). The private
 * homepage must not change them; its own tests are in hand/. build/check-dist.test.ts checks
 * the build-time gate, and check-dist the built files.
 */
const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ProfileProvider>
        <AppRoutes />
      </ProfileProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

describe("public routes", () => {
  it("/ is still the tabbed homepage with its list of apps", () => {
    const { container } = at("/");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Public");
    expect(screen.getByRole("tabpanel").querySelectorAll(".ui-list a").length).toBeGreaterThan(0);
    expect(container.querySelector(".home")).not.toBeNull();
    expect(container.querySelector(".hand-page")).toBeNull();
    expect(screen.queryByText(/waiting on you/)).not.toBeInTheDocument();
  });

  it("/all does not exist", () => {
    at("/all");
    expect(screen.getByRole("link", { name: "Back to Commons" })).toBeInTheDocument();
  });
});
