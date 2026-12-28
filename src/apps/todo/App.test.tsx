import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Todo } from "./App";
import { createFakeTodo, SAMPLE, type FakeSeed } from "./fakeTodo";
import { SETTLE_MS } from "./store";
import { STORAGE_KEY } from "./unsavedStorage";

const EVERY = [1, 2, 3, 4, 5, 6, 7];

function open(fake: ReturnType<typeof createFakeTodo>, path = "/apps/todo") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Todo api={fake.api} />
    </MemoryRouter>,
  );
}
function setup(seed: FakeSeed = {}, path?: string) {
  const fake = createFakeTodo(seed);
  const view = open(fake, path);
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  return { ...fake, ...view, user };
}
const box = () => screen.getByRole("textbox", { name: /^Add a to-do/ });
const rows = (scope: HTMLElement) =>
  [...scope.querySelectorAll(".td-row__text")].map((n) => n.textContent ?? "");
const toDo = () => screen.getByRole("list", { name: "To do" });
const group = (name: RegExp) => screen.getByRole("region", { name });
const tickbox = (name: string) => screen.findByRole("checkbox", { name });
const settle = () => act(() => vi.advanceTimersByTimeAsync(SETTLE_MS + 50));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 11, 27, 9, 30));
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("adding", () => {
  it("Enter adds and keeps the focus for the next one", async () => {
    const { user } = setup();
    expect(await screen.findByText("Nothing on your list yet. What's first?")).toBeInTheDocument();
    await user.type(box(), "One{Enter}Two{Enter}  {Enter}");
    expect(box()).toHaveFocus();
    expect(rows(toDo())).toEqual(["One", "Two"]);
  });

  it("adds a repeat, then goes back to once", async () => {
    const { user, calls } = setup();
    await user.type(box(), "Vitamins");
    await user.click(screen.getByRole("button", { name: "Repeat" }));
    await user.click(screen.getByRole("button", { name: "Weekdays" }));
    expect(screen.getByText(/The first one is Mon 28 Dec/)).toBeInTheDocument();
    await user.type(box(), "{Enter}");
    // Not due on a Sunday: it says when the first one is.
    expect((await screen.findAllByText(/Added. The first one is Mon 28 Dec/)).length).toBeGreaterThan(0);
    await user.type(box(), "Plain{Enter}");
    await waitFor(() => expect(calls).toEqual(["addRepeat Vitamins", "add Plain"]));
  });
});

describe("ticking", () => {
  it("shows at once, keeps its place for a moment, then settles under Done and can be unticked", async () => {
    const { user } = setup(SAMPLE);
    await user.click(await tickbox("Water the plants"));
    expect(await tickbox("Water the plants")).toBeChecked();
    expect(rows(toDo())[0]).toBe("Water the plants");
    await settle();
    expect(rows(group(/^Done/))).toEqual(["Post the parcel", "Water the plants"]);
    await user.click(await tickbox("Water the plants"));
    await settle();
    expect(rows(toDo())).toContain("Water the plants");
  });

  it("with the keyboard, the focus goes on to the next one", async () => {
    const { user } = setup(SAMPLE);
    (await tickbox("Water the plants")).focus();
    await user.keyboard(" ");
    await settle();
    expect(await tickbox("Buy oat milk and coffee filters")).toHaveFocus();
  });

  it("a failed save is taken back and said, and Try again sends it", async () => {
    const { user, setMode, calls } = setup(SAMPLE);
    await tickbox("Water the plants");
    setMode("writes_offline");
    await user.click(await tickbox("Water the plants"));
    expect(await screen.findByText(/“Water the plants” wasn't ticked off/)).toBeInTheDocument();
    expect(await tickbox("Water the plants")).not.toBeChecked();
    setMode("ok");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(rows(group(/^Done/))).toContain("Water the plants");
    expect(screen.queryByText(/wasn't ticked off/)).toBeNull();
    expect(calls).toEqual(["tick", "tick"]);
  });
});

describe("new to-dos that don't get through", () => {
  it("stay on the page with their text, and trying again makes no duplicate", async () => {
    const { user, setMode, texts } = setup();
    await screen.findByText(/What's first/);
    setMode("writes_offline");
    await user.type(box(), "Keep me{Enter}");
    const failed = await screen.findByRole("alert", { name: "Not saved" });
    expect(failed).toHaveTextContent("Keep me");
    // The second try arrives, but its answer is lost.
    setMode("lost");
    await user.click(within(failed).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(rows(toDo())).toEqual(["Keep me"]));
    expect(screen.queryByRole("alert", { name: "Not saved" })).toBeNull();
    expect(texts()).toEqual(["Keep me"]);
  });

  it("survive closing the page, with what was still in the box", async () => {
    const fake = createFakeTodo({}, "writes_offline");
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const first = open(fake);
    await user.type(box(), "Keep me{Enter}half a thou");
    await screen.findByRole("alert", { name: "Not saved" });
    first.unmount();
    fake.setMode("ok");
    open(fake);
    expect(box()).toHaveValue("half a thou");
    expect(fake.texts()).toEqual([]);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(fake.texts()).toEqual(["Keep me"]));
    await user.clear(box());
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toBeNull());
  });
});

describe("the day", () => {
  it("rolls over at midnight: open ones become left over, a missed repeat doesn't pile up", async () => {
    vi.setSystemTime(new Date(2026, 11, 27, 23, 59, 50));
    setup({
      items: [{ text: "Unfinished", day: "2026-12-27" }],
      repeats: [{ text: "Stretch", weekdays: EVERY, startDay: "2026-12-01" }],
    });
    await tickbox("Unfinished");
    expect(screen.getByText("Sunday 27 December")).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(11_000));
    expect(await screen.findByText("Monday 28 December")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Today" })).toBeInTheDocument();
    await waitFor(() => expect(rows(group(/^Left over/))).toEqual(["Unfinished"]));
    expect(screen.getByText("from Sun 27 Dec")).toBeInTheDocument();
    expect(rows(toDo())).toEqual(["Stretch"]);
  });

  it("starts on today again when it is opened the next morning", async () => {
    setup(SAMPLE, "/apps/todo?day=2026-12-30");
    await screen.findByRole("heading", { name: "Wednesday" });
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    vi.setSystemTime(new Date(2026, 11, 28, 7, 0));
    visibility.mockReturnValue("visible");
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(await screen.findByRole("heading", { name: "Today" })).toBeInTheDocument();
    expect(screen.getByText("Monday 28 December")).toBeInTheDocument();
    visibility.mockRestore();
  });

  it("fetches again when the page is shown (another device)", async () => {
    const { api } = setup();
    await screen.findByText(/What's first/);
    await api.addItem({ id: "from-the-phone", text: "From the phone", day: "2026-12-27" });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(await tickbox("From the phone")).toBeInTheDocument();
  });

  it("past days show what was done, future ones can be planned, and there is a way back", async () => {
    const { user } = setup(SAMPLE);
    await user.click(await screen.findByRole("button", { name: "Previous day" }));
    await waitFor(() => expect(rows(group(/^Done/))).toEqual(["Sweep the porch"]));
    expect(screen.queryByRole("textbox")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Back to today" }));
    await user.click(await screen.findByRole("button", { name: "Next day" }));
    await user.type(box(), "Buy stamps{Enter}");
    await waitFor(() => expect(rows(toDo())).toContain("Buy stamps"));
    expect(rows(toDo())).toContain("Pack for the trip");
  });
});

describe("left over", () => {
  it("moves to today only when asked, and back with Undo", async () => {
    const { user } = setup(SAMPLE);
    await user.click(await screen.findByRole("button", { name: "Do today: Return the library books" }));
    expect(rows(toDo())).toContain("Return the library books");
    expect(screen.queryByRole("region", { name: /^Left over/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(rows(group(/^Left over/))).toEqual(["Return the library books"]));
  });
});

describe("changing one", () => {
  it("reorders with buttons, says where it went, and keeps the focus", async () => {
    const { user } = setup(SAMPLE);
    await user.click(await screen.findByRole("button", { name: "Edit Book a table for Saturday" }));
    screen.getByRole("button", { name: "Move up" }).focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Moved to 2 of 3")).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(screen.getByRole("button", { name: "Move up" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(rows(toDo())[0]).toBe("Book a table for Saturday"));
    expect(screen.getByRole("button", { name: "Move up" })).toHaveAttribute("aria-disabled", "true");
  });

  it("deletes with an Undo that has the focus", async () => {
    const { user } = setup(SAMPLE);
    await user.click(await screen.findByRole("button", { name: "Edit Water the plants" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("checkbox", { name: "Water the plants" })).toBeNull();
    expect(screen.getByRole("button", { name: "Undo" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(rows(toDo())[0]).toBe("Water the plants");
  });

  it("a failed edit keeps the form open with the new text", async () => {
    const { user, setMode, texts } = setup(SAMPLE);
    await user.click(await screen.findByRole("button", { name: "Edit Water the plants" }));
    const text = screen.getByLabelText("Text");
    await user.clear(text);
    await user.type(text, "Water the ferns");
    setMode("error");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Not saved\. Commons couldn't/)).toBeInTheDocument();
    expect(screen.getByLabelText("Text")).toHaveValue("Water the ferns");
    setMode("ok");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(texts()).toContain("Water the ferns"));
    await waitFor(() => expect(screen.queryByLabelText("Text")).toBeNull());
  });

  it("turns one into a repeat without losing or doubling it when it fails halfway", async () => {
    const { user, setMode } = setup({ items: [{ text: "Stretch", day: "2026-12-27" }] });
    await user.click(await screen.findByRole("button", { name: "Edit Stretch" }));
    await user.click(screen.getByRole("button", { name: "Every day" }));
    setMode("lost");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText(/Not saved\./);
    setMode("ok");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(rows(toDo())).toEqual(["Stretch"]));
    expect(within(toDo()).getByText("Every day")).toBeInTheDocument();
  });

  it("Esc closes an untouched form", async () => {
    const { user } = setup(SAMPLE);
    await user.click(await screen.findByRole("button", { name: "Edit Water the plants" }));
    screen.getByLabelText("Text").focus();
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Text")).toBeNull();
  });
});

describe("repeats", () => {
  it("stop from today on, with Undo, and stay under Ended", async () => {
    const { user } = setup(SAMPLE);
    const row = async () =>
      within(await screen.findByRole("list", { name: "To do" })).findByRole("button", {
        name: "Edit Stretch for ten minutes",
      });
    await user.click(await row());
    await user.click(screen.getByRole("button", { name: "Stop repeating" }));
    expect(rows(toDo())).not.toContain("Stretch for ten minutes");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await user.click(await row());
    await user.click(screen.getByRole("button", { name: "Stop repeating" }));
    await waitFor(() =>
      expect(rows(screen.getByRole("list", { name: "Ended", hidden: true }))).toEqual([
        "Stretch for ten minutes",
      ]),
    );
  });
});

it("says so when the list can't be loaded, and tries again", async () => {
  const fake = createFakeTodo(SAMPLE, "offline");
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  open(fake);
  expect(await screen.findByText("Couldn't load your to-dos.")).toBeInTheDocument();
  fake.setMode("ok");
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await tickbox("Water the plants")).toBeInTheDocument();
});
