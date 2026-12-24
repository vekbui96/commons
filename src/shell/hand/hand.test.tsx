import { createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetTabBadges } from "../tabBadges";
import { AllPageView } from "./AllPage";
import { ALL_DOWN, BUSY, CLEAR, SAMPLE_CARDS, SAMPLE_HAND } from "./fixtures";
import { Hand } from "./Hand";
import { HandHomeView } from "./HandHome";
import { HAND_MAX, resetPins, setPins } from "./pins";

const Where = () => <span data-testid="where">{useLocation().pathname}</span>;
const where = () => screen.getByTestId("where").textContent;
const at = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      {ui}
      <Where />
    </MemoryRouter>,
  );
const homePage = (props: Partial<ComponentProps<typeof HandHomeView>> = {}) =>
  at(<HandHomeView cards={SAMPLE_CARDS} sources={CLEAR} onRetry={() => {}} {...props} />);

const hand = () => within(screen.getByRole("list", { name: "Your hand" }));
const front = () => document.querySelector(".hand__slot.is-front .ui-playcard__title")?.textContent;

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  setPins(SAMPLE_HAND);
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  resetPins();
  resetTabBadges();
});

describe("the hand", () => {
  const cards = SAMPLE_HAND.map((key) => SAMPLE_CARDS.find((c) => c.key === key)!);

  it("is a list of real links in reading order, with the middle card in front", () => {
    at(<Hand cards={cards} />);
    const links = hand().getAllByRole("link");
    expect(links.map((l) => l.querySelector(".ui-playcard__title")?.textContent)).toEqual(
      cards.map((c) => c.name),
    );
    expect(links[1]).toHaveAttribute("href", "/apps/units");
    expect(links[0]).toHaveAttribute("target", "_blank");
    expect(links[0]).toHaveAttribute("rel", "noopener noreferrer");
    expect(links[0]).toHaveAccessibleName(/opens in a new tab/);
    expect(front()).toBe("Status");
  });

  it("follows the keyboard: Tab, arrows, Home and End; Enter opens", async () => {
    const user = userEvent.setup();
    at(<Hand cards={cards} />);
    await user.tab();
    expect(front()).toBe("Card shelf");
    await user.keyboard("{ArrowRight}");
    expect(front()).toBe("Unit helper");
    await user.keyboard("{End}{ArrowRight}");
    expect(front()).toBe("Garden log");
    await user.keyboard("{Home}{ArrowRight}{Enter}");
    expect(where()).toBe("/apps/units");
  });

  // jsdom has no PointerEvent: a plain event with the fields the hand reads.
  function pointer(type: "pointerDown" | "pointerMove" | "pointerCancel", el: Element, x = 0) {
    const event = createEvent[type](el);
    Object.defineProperties(event, {
      pointerType: { value: "touch" },
      isPrimary: { value: true },
      clientX: { value: x },
      clientY: { value: 0 },
    });
    fireEvent(el, event);
  }

  it("touch: a tap on a card behind brings it forward, a tap in front opens it", () => {
    at(<Hand cards={cards} />);
    const units = hand().getByRole("link", { name: /Unit helper/ });
    pointer("pointerDown", units);
    fireEvent.click(units);
    expect(front()).toBe("Unit helper");
    expect(where()).toBe("/");
    pointer("pointerDown", units);
    fireEvent.click(units);
    expect(where()).toBe("/apps/units");
  });

  it("touch: a swipe turns the hand and never opens a card", () => {
    at(<Hand cards={cards} />);
    const link = hand().getByRole("link", { name: /Status/ });
    pointer("pointerDown", link, 200);
    pointer("pointerMove", link, 140);
    expect(front()).toBe("Plan board");
    // The swipe is claimed from the browser (no fling that would eat the next tap).
    const move = createEvent.touchMove(link, { cancelable: true });
    fireEvent(link, move);
    expect(move.defaultPrevented).toBe(true);
    pointer("pointerMove", link, 320);
    expect(front()).toBe("Card shelf");
    fireEvent.click(link);
    expect(where()).toBe("/");
  });

  it("touch: a tap the browser turned into a scroll doesn't block the next one", () => {
    at(<Hand cards={cards} />);
    const units = hand().getByRole("link", { name: /Unit helper/ });
    pointer("pointerDown", units);
    pointer("pointerCancel", units);
    fireEvent.click(units);
    expect(where()).toBe("/apps/units");
  });

  it("gives an app without its own art the default card", () => {
    at(<Hand cards={cards} />);
    expect(
      hand()
        .getByRole("link", { name: /Garden log/ })
        .querySelector("text"),
    ).toHaveTextContent("G");
  });
});

describe("the private homepage", () => {
  it("shows what's waiting, the hand, and every app that isn't set aside", () => {
    homePage({ sources: BUSY });
    expect(screen.getByRole("heading", { name: "Three things are waiting on you" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Approve: Sample screen/ })).toHaveAttribute(
      "href",
      "/apps/loops-queue",
    );
    // By selector: it is display: none below 75rem, and jsdom is narrow.
    expect(document.querySelectorAll('[aria-label="Apps by purpose"] a')).toHaveLength(
      SAMPLE_CARDS.length - 1,
    );
    expect(screen.queryByText("Lamp test")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "All 6" })[0]).toHaveAttribute("href", "/all");
  });

  it("offers Try again when a source is down, and never says nothing is waiting", async () => {
    const onRetry = vi.fn();
    homePage({ sources: ALL_DOWN, onRetry });
    expect(screen.queryByText(/Nothing is waiting/)).not.toBeInTheDocument();
    expect(screen.getByText("Ops isn't answering.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("an empty hand says where to pick cards", () => {
    setPins([]);
    homePage();
    expect(screen.getByRole("link", { name: "Pick some cards" })).toHaveAttribute("href", "/all");
  });
});

describe("find", () => {
  it("opens with /, filters, and Enter opens the first match", async () => {
    const user = userEvent.setup();
    homePage();
    await user.keyboard("/");
    const dialog = within(screen.getByRole("dialog", { name: "Find" }));
    expect(screen.getByRole("searchbox")).toHaveFocus();
    expect(dialog.getAllByRole("link")).toHaveLength(SAMPLE_CARDS.length);
    await user.keyboard("lamp");
    expect(dialog.getAllByRole("link")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(where()).toBe("/apps/home");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("types a / in the field instead of opening again, and says when nothing matches", async () => {
    const user = userEvent.setup();
    homePage();
    await user.keyboard("/");
    await user.keyboard("a/b");
    expect(screen.getByRole("searchbox")).toHaveValue("a/b");
    expect(screen.getByText(/No app matches/)).toBeInTheDocument();
  });

  it("the arrows move between the field and the matches", async () => {
    const user = userEvent.setup();
    homePage();
    await user.keyboard("/{ArrowDown}");
    expect(document.activeElement).toHaveTextContent("Card shelf");
    await user.keyboard("{ArrowDown}{ArrowUp}{ArrowUp}");
    expect(screen.getByRole("searchbox")).toHaveFocus();
  });
});

describe("all apps", () => {
  it("lists every app by purpose, the set-aside ones too", () => {
    at(<AllPageView cards={SAMPLE_CARDS} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Play",
      "Make",
      "Run",
      "More",
      "Set aside",
    ]);
    expect(screen.getByRole("link", { name: /Lamp test/ })).toHaveAttribute("href", "/apps/home");
  });

  it("changes the hand, and goes back to the default", async () => {
    const user = userEvent.setup();
    at(<AllPageView cards={SAMPLE_CARDS} />);
    const lamp = screen.getByRole("button", { name: "Lamp test in hand" });
    expect(lamp).toHaveAttribute("aria-pressed", "false");
    await user.click(lamp);
    expect(lamp).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(localStorage.getItem("commons-hand")!)).toEqual([...SAMPLE_HAND, "home"]);
    await user.click(screen.getByRole("button", { name: "Use the default hand" }));
    expect(localStorage.getItem("commons-hand")).toBeNull();
  });

  it("says when the hand is full instead of dropping a card", async () => {
    const many = Array.from({ length: HAND_MAX + 1 }, (_, i) => ({
      ...SAMPLE_CARDS[1]!,
      key: `c${i}`,
      name: `Card ${i}`,
    }));
    setPins(many.slice(0, HAND_MAX).map((c) => c.key));
    at(<AllPageView cards={many} />);
    await userEvent.click(screen.getByRole("button", { name: `Card ${HAND_MAX} in hand` }));
    expect(screen.getByRole("status")).toHaveTextContent("Your hand is full at 9");
    expect(JSON.parse(localStorage.getItem("commons-hand")!)).toHaveLength(HAND_MAX);
  });

  it("says when this browser won't keep the choice", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    at(<AllPageView cards={SAMPLE_CARDS} />);
    await userEvent.click(screen.getByRole("button", { name: "Lamp test in hand" }));
    expect(screen.getByRole("status")).toHaveTextContent("This browser won't remember it");
  });
});
