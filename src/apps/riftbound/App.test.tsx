import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RiftboundApp from "./App";
import { STORE_NAME } from "./storage";

async function pick(user: ReturnType<typeof userEvent.setup>, name: string) {
  const list = screen.getByRole("list", { name: "Legends" });
  await user.click(within(list).getByRole("button", { name: new RegExp(name) }));
}

describe("Riftbound Matchup Companion", () => {
  beforeEach(() => localStorage.clear());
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
    expect(screen.getByRole("button", { name: "Copy deck list" })).toBeEnabled();
  });

  it("manual edits are validated, kept, and reset", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Rengar, Pridestalker");
    await user.click(screen.getByRole("button", { name: "G2" }));
    await user.click(screen.getByRole("button", { name: "One more Hush in" }));
    const checks = screen.getByRole("list", { name: "Deck checks" });
    expect(
      within(checks)
        .getByText(/Cards in = cards out/)
        .closest("li"),
    ).toHaveTextContent("Fix");
    expect(screen.getByRole("button", { name: "Copy deck list" })).toBeDisabled();
    expect(JSON.parse(localStorage.getItem(STORE_NAME)!).edits).not.toEqual({});
    await user.click(screen.getByRole("button", { name: "One more Vilemaw out" }));
    expect(screen.getByRole("button", { name: "Copy deck list" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Reset to the plan" }));
    expect(screen.getByLabelText("0 Hush in")).toBeInTheDocument();
  });

  it("copies the deck list", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<RiftboundApp />);
    await pick(user, "Rengar, Pridestalker");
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
    expect(screen.getByText(/No sideboard plan for this matchup yet/)).toBeInTheDocument();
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

  it("has a quick reference mode", async () => {
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Vex, Gloomist");
    await user.click(screen.getByRole("switch", { name: "Quick reference" }));
    expect(screen.queryByRole("heading", { name: "Sideboard" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What I need to know" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Biggest threats" })).toBeInTheDocument();
  });

  it("makes no network requests of its own", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    render(<RiftboundApp />);
    await pick(user, "Vex, Gloomist");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
