import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppShell } from "./AppShell";
import { SiteMark } from "./SiteMark";

const future = { v7_startTransition: true, v7_relativeSplatPath: true } as const;

function renderShell(backTo?: string) {
  return render(
    <MemoryRouter initialEntries={["/apps/demo"]} future={future}>
      <AppShell title="A long app name that may wrap on phones" backTo={backTo}>
        <p>Body</p>
      </AppShell>
    </MemoryRouter>,
  );
}

afterEach(() => {
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
});

describe("AppShell header", () => {
  it("uses the shared header, as on the homepage", () => {
    const { container } = renderShell();
    const header = container.querySelector("header");
    expect(header).toHaveClass("ui-header");
    expect(header?.querySelector(".ui-header__bar")).not.toBeNull();
  });

  it("shows a pill back link to Commons that goes to the back target", () => {
    renderShell("/tab/tools");
    const back = screen.getByRole("link", { name: /Commons/ });
    expect(back).toHaveClass("ui-header__pill");
    expect(back).toHaveAttribute("href", "/tab/tools");
  });

  it("keeps the app title as the page's only h1, in the header's second row", () => {
    const { container } = renderShell();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("A long app name that may wrap on phones");
    expect(headings[0]).toHaveClass("ui-header__title");
    expect(container.querySelector(".ui-header__bar h1")).toBeNull();
  });

  it("shows the scroll edge only once the page has scrolled", () => {
    const { container } = renderShell();
    const header = container.querySelector("header");
    expect(header).not.toHaveAttribute("data-scrolled");
    act(() => {
      Object.defineProperty(window, "scrollY", { value: 120, configurable: true });
      window.dispatchEvent(new Event("scroll"));
    });
    expect(header).toHaveAttribute("data-scrolled");
  });
});

describe("SiteMark", () => {
  it("is the homepage-sized Private badge", () => {
    render(<SiteMark privateSite />);
    expect(screen.getByText("Private").closest(".ui-site-mark")).toHaveClass("ui-badge");
  });
});
