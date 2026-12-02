import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ChangelogApp from "./App";
import { ENTRIES } from "./parts";

function titles(): string[] {
  const list = screen.getByRole("list", { name: "Changelog" });
  return within(list)
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent ?? "");
}

describe("Changelog", () => {
  it("lists every entry newest first, with its date, project, problem and what shipped", () => {
    render(<ChangelogApp />);
    expect(titles()).toEqual(ENTRIES.map((entry) => entry.title));
    const first = screen.getByRole("list", { name: "Changelog" }).querySelector("li")!;
    expect(within(first).getByText("Problem")).toBeInTheDocument();
    expect(within(first).getByText("Shipped")).toBeInTheDocument();
    expect(first.querySelector("time")).toHaveAttribute("datetime", ENTRIES[0]!.date);
  });

  it("filters by project and says how many entries are shown", async () => {
    const user = userEvent.setup();
    render(<ChangelogApp />);
    const filter = screen.getByRole("group", { name: "Project" });
    expect(within(filter).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(filter).getByRole("button", { name: "CardLens" }));
    const cardlens = ENTRIES.filter((entry) => entry.project === "cardlens");
    expect(titles()).toEqual(cardlens.map((entry) => entry.title));
    expect(screen.getByText(/entries for CardLens/)).toHaveTextContent(
      `${cardlens.length} entries for CardLens`,
    );
    await user.click(within(filter).getByRole("button", { name: "All" }));
    expect(titles()).toHaveLength(ENTRIES.length);
  });

  it("has no links", () => {
    const { container } = render(<ChangelogApp />);
    expect(container.querySelectorAll("a")).toHaveLength(0);
  });
});
