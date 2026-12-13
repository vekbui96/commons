import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RiftboundApp from "./App";
import { STORE_NAME } from "./storage";

async function pick(user: ReturnType<typeof userEvent.setup>, name: string) {
  const list = screen.getByRole("list", { name: "Legends" });
  await user.click(within(list).getByRole("button", { name: new RegExp(name) }));
}

describe("Riftbound Matchup Companion", { timeout: 20_000 }, () => {
  beforeEach(() => {
    localStorage.clear();
    // jsdom has no layout or scrolling.
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });
  afterEach(() => vi.restoreAllMocks());

  it("starts with the legend picker open and the format shown", () => {
    render(<RiftboundApp />);
    expect(screen.getByText("Choose the opponent's legend to see the matchup.")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Legends" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Format and ban list" })).toBeInTheDocument();
    expect(screen.getByText(/Legal Jibber Jabber/)).toBeInTheDocument();
  });

  it("searches legends and fills the whole dashboard on pick, without a reload", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await user.type(screen.getByLabelText("Search legends"), "kai's");
    const list = screen.getByRole("list", { name: "Legends" });
    expect(within(list).getAllByRole("button")).toHaveLength(1);
    await pick(user, "Kai'Sa, Daughter of the Void");
    expect(screen.getByRole("heading", { name: "What I need to know" })).toBeInTheDocument();
    const summary = screen.getByRole("list", { name: "Summary" });
    expect(within(summary).getByText(/S tier after the bans/)).toBeInTheDocument();
    expect(within(summary).getByText(/Not a Shen matchup rate/)).toBeInTheDocument();
    const threats = screen.getByRole("list", { name: "Threats" });
    expect(within(threats).getAllByRole("listitem")[0]).toHaveTextContent("Icathian Rain, Kai'Sa");
    expect(screen.getByText(/Difficulty:/)).toHaveTextContent("Not rated");
    // The pick hands focus to the summary heading.
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "What I need to know" }));
  });

  it("game 1 says no sideboarding; game 2 applies the plan and keeps the checks green", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Mordekaiser, Iron Revenant");
    expect(
      within(screen.getByRole("list", { name: "Summary" })).getByText(/Game 1: no sideboarding/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "G2" }));
    const summary = screen.getByRole("list", { name: "Summary" });
    expect(
      within(summary).getByText(
        /Sideboard in 1 Decree of Focus, 2 Akali, Silent; out 2 Fiora, Victorious, 1 Hidden Blade/,
      ),
    ).toBeInTheDocument();
    const checks = screen.getByRole("list", { name: "Deck checks" });
    expect(within(checks).queryAllByText("Fix")).toHaveLength(0);
    expect(screen.getByText(/^(All \d+ checks pass\.|\d+ of \d+ pass, \d+ to check:)$/)).toBeInTheDocument();
    const bringIn = screen.getByRole("list", { name: "Bring in" });
    expect(within(bringIn).getByText("Akali, Silent").closest("li")).toHaveTextContent("+2");
    expect(screen.getByRole("button", { name: "Copy deck list" })).toBeEnabled();
  });

  it("game 1 previews the game 2 swaps on one line and opens them in one tap", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Mordekaiser, Iron Revenant");
    expect(screen.getByText(/Game 2 swaps:/).closest("p")).toHaveTextContent(
      "+1 Decree of Focus · +2 Akali, Silent · −2 Fiora, Victorious · −1 Hidden Blade",
    );
    expect(screen.queryByRole("button", { name: "Copy deck list" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open game 2 swaps" }));
    expect(screen.getByRole("button", { name: "G2" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Copy deck list" })).toBeEnabled();
  });

  it("manual edits are validated, kept, and reset", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Rengar, Pridestalker");
    await user.click(screen.getByRole("button", { name: "G2" }));
    await user.click(screen.getByRole("button", { name: "Edit swaps" }));
    await user.click(screen.getByRole("button", { name: /^Show all \d+ cards$/ }));
    await user.click(screen.getByRole("button", { name: "One more Hush in" }));
    const toLook = screen.getByRole("list", { name: "Checks to look at" });
    expect(
      within(toLook)
        .getByText(/Cards in = cards out/)
        .closest("li"),
    ).toHaveTextContent("Fix");
    expect(screen.getByRole("button", { name: "Copy deck list" })).toBeDisabled();
    expect(JSON.parse(localStorage.getItem(STORE_NAME)!).edits).not.toEqual({});
    await user.click(screen.getByRole("button", { name: "One more Vilemaw out" }));
    expect(screen.getByRole("button", { name: "Copy deck list" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Reset to the plan" }));
    expect(within(screen.getByRole("group", { name: "Hush, bring in" })).getByText("0")).toBeInTheDocument();
  });

  it("Edit swaps shows only the cards with a count until Show all, with one live total", async () => {
    const user = userEvent.setup();
    const { container } = render(<RiftboundApp />);
    await pick(user, "Mordekaiser, Iron Revenant");
    await user.click(screen.getByRole("button", { name: "G2" }));
    expect(screen.queryByRole("group", { name: /, bring in$/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Edit swaps" }));
    const steppers = () => screen.getAllByRole("group", { name: /, (bring in|take out)$/ });
    // 1 Decree of Focus + 2 Akali in; 2 Fiora + 1 Hidden Blade out: four cards.
    expect(steppers()).toHaveLength(4);
    const sideboard = container.querySelector("#rb-sec-sideboard")!;
    const live = [...sideboard.querySelectorAll("[aria-live]")].filter(
      (el) => el.getAttribute("role") !== "status",
    );
    expect(live).toHaveLength(1);
    expect(live[0]).toHaveTextContent("3 in, 3 out");
    await user.click(screen.getByRole("button", { name: /^Show all \d+ cards$/ }));
    expect(steppers().length).toBeGreaterThan(4);
    expect(within(screen.getByRole("group", { name: "Hush, bring in" })).getByText("0")).toBeInTheDocument();
  });

  it("copies the deck list", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<RiftboundApp />);
    await pick(user, "Rengar, Pridestalker");
    await user.click(screen.getByRole("button", { name: "G2" }));
    await user.click(screen.getByRole("button", { name: "Copy deck list" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Legend: Shen, Eye of Twilight"));
    expect(await screen.findByText("Deck list copied.")).toBeInTheDocument();
  });

  it("renders a legend with no notes honestly", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await user.type(screen.getByLabelText("Search legends"), "Teemo");
    await pick(user, "Teemo, Swift Scout");
    expect(screen.getByText(/No matchup notes for Teemo yet/)).toBeInTheDocument();
    expect(screen.getAllByText("Not rated").length).toBeGreaterThan(0);
    expect(screen.getByText(/Game 2 swaps:/).closest("p")).toHaveTextContent("no plan for this matchup yet");
    await user.click(screen.getByRole("button", { name: "G2" }));
    expect(screen.getAllByText(/No sideboard plan for this matchup yet/).length).toBeGreaterThan(0);
  });

  it("shows source labels with the full metadata", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Kennen, Heart of the Tempest");
    expect(screen.getAllByText("Creator guide").length).toBeGreaterThan(0);
    expect(screen.getAllByText("AI analysis").length).toBeGreaterThan(0);
    const label = screen.getAllByText("Creator guide")[0]!.closest("details")!;
    expect(within(label).getByText("Confidence")).toBeInTheDocument();
    expect(within(label).getByText("Deck version")).toBeInTheDocument();
    expect(within(label).getByRole("link")).toHaveAttribute(
      "href",
      expect.stringMatching(/^https:\/\/metafy\.gg\//),
    );
  });

  it("quick reference keeps the summary, the swaps with Copy, three threats and the mulligan", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Mordekaiser, Iron Revenant");
    await user.click(screen.getByRole("button", { name: "Quick" }));
    expect(screen.getByRole("heading", { name: "What I need to know" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sideboard" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Biggest threats" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Mulligan and battlefield" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Game plan" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Deck version")).not.toBeInTheDocument();
    expect(screen.getByText(/Game 2 swaps:/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "G2" }));
    expect(
      within(screen.getByRole("list", { name: "Bring in" })).getByText("Akali, Silent"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy deck list" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Edit swaps" })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "Threats" })).getAllByRole("listitem").length,
    ).toBeLessThanOrEqual(3);
    // The disclaimer stays visible in every mode.
    expect(screen.getByText(/Unofficial fan tool/)).toBeInTheDocument();
  });

  it("keeps the matchup bar sticky once a legend is picked, and Change reopens the picker", async () => {
    const user = userEvent.setup();
    const { container } = render(<RiftboundApp />);
    const bar = () => container.querySelector(".rb-bar")!;
    expect(bar()).not.toHaveClass("is-sticky");
    expect(screen.getByRole("button", { name: "Quick" })).toBeDisabled();
    await pick(user, "Vex, Gloomist");
    expect(bar()).toHaveClass("is-sticky");
    expect(within(bar() as HTMLElement).getByRole("button", { name: "G2" })).toBeInTheDocument();
    expect(within(bar() as HTMLElement).getByRole("button", { name: "2nd" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Legends" })).not.toBeInTheDocument();
    const change = within(bar() as HTMLElement).getByRole("button", { name: /vs Vex/ });
    expect(change).toHaveAttribute("aria-expanded", "false");
    await user.click(change);
    expect(change).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("list", { name: "Legends" })).toBeInTheDocument();
    expect(screen.getByLabelText("Search legends")).toHaveFocus();
    // The intro shows only before a pick; the deck version moved to the deck section.
    expect(screen.queryByText(/Pick the legend you are facing/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Deck version")).toBeInTheDocument();
  });

  it("makes no network requests of its own", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Vex, Gloomist");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
