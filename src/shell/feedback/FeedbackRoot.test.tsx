import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as ApiModule from "./api";
import type { Batch, Inbox, Item } from "./api";
import { FeedbackButton } from "./FeedbackButton";
import { FeedbackRoot } from "./FeedbackRoot";
import { setFeedbackActive } from "./store";
import { NO_NOTE } from "./useDraft";

// The API module is replaced by an in-memory draft; the real calls are covered in client tests.
const server = vi.hoisted(() => ({
  batch: null as Batch | null,
  calls: [] as string[],
}));

vi.mock("./api", async (importOriginal) => {
  const real = await importOriginal<typeof ApiModule>();
  const now = "2026-01-01T00:00:00Z";
  const find = (id: string) => server.batch!.items.find((i) => i.id === id)!;
  return {
    ...real,
    listDrafts: vi.fn(async () => {
      server.calls.push("list");
      return server.batch ? [{ ...server.batch, itemCount: server.batch.items.length }] : [];
    }),
    getBatch: vi.fn(async () => structuredClone(server.batch!)),
    createBatch: vi.fn(async () => {
      server.calls.push("create");
      server.batch = {
        id: "fbb_00000000000000aa",
        status: "draft",
        createdAt: now,
        updatedAt: now,
        submittedAt: null,
        items: [],
        inbox: null,
      };
      return structuredClone(server.batch);
    }),
    addItem: vi.fn(async (_batchId: string, input: Omit<Item, "id">) => {
      server.calls.push("add");
      const n = server.batch!.items.length + 1;
      const item: Item = {
        ...input,
        id: `fbi_00000000000000${String(n).padStart(2, "0")}`,
        batchId: server.batch!.id,
        position: n,
        screenshot: null,
        createdAt: now,
        updatedAt: now,
      } as Item;
      server.batch!.items.push(item);
      return structuredClone(item);
    }),
    updateItem: vi.fn(async (_b: string, itemId: string, patch: Partial<Item>) => {
      server.calls.push(`patch ${itemId} ${Object.keys(patch).join(",")}`);
      Object.assign(find(itemId), patch);
      return structuredClone(find(itemId));
    }),
    removeItem: vi.fn(async (_b: string, itemId: string) => {
      server.batch!.items = server.batch!.items.filter((i) => i.id !== itemId);
    }),
    putScreenshot: vi.fn(),
    getScreenshot: vi.fn(async () => new Blob([new Uint8Array([1])], { type: "image/png" })),
    submitBatch: vi.fn(async () => {
      server.calls.push("submit");
      server.batch = { ...server.batch!, status: "submitted", submittedAt: now };
      return structuredClone(server.batch);
    }),
    getInbox: vi.fn(async (): Promise<Inbox> => ({
      spoolReady: true,
      counts: { draft: 0, submitted: 1, "picked-up": 0, planned: 0, done: 0, rejected: 0, failed: 1 },
      batches: [
        {
          id: "fbb_00000000000000aa",
          submittedAt: now,
          itemCount: 1,
          inbox: { state: "submitted", updatedAt: now, refs: [], spool: "outbox" },
        },
        {
          id: "fbb_00000000000000ab",
          submittedAt: now,
          itemCount: 2,
          inbox: {
            state: "failed",
            updatedAt: now,
            refs: [],
            spool: "processed",
            reason: "needs-ve",
            note: "plan failed 3 times",
          },
        },
        {
          id: "fbb_00000000000000ac",
          submittedAt: now,
          itemCount: 1,
          inbox: {
            state: "rejected",
            updatedAt: now,
            refs: [],
            spool: "processed",
            reason: null,
            note: null,
          },
        },
      ],
    })),
  };
});

function setup() {
  const host = document.createElement("div");
  document.body.append(host);
  const user = userEvent.setup();
  render(
    <>
      <FeedbackButton />
      <FeedbackRoot host={host} />
    </>,
  );
  return { user };
}

beforeEach(() => {
  // jsdom has no blob URLs.
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
  server.batch = null;
  server.calls = [];
  localStorage.clear();
  window.location.hash = "#/apps/units";
});

afterEach(() => {
  act(() => setFeedbackActive(false));
});

describe("Live feedback", () => {
  it("the button turns feedback mode on: a toolbar with Mouse, Screenshot, Mobile and Done, focus on Mouse", async () => {
    const { user } = setup();
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Live feedback" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    await user.click(button);
    const bar = screen.getByRole("toolbar", { name: "Live feedback" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    for (const name of ["Mouse", "Screenshot", "Mobile", "Done"]) {
      expect(within(bar).getByRole("button", { name: new RegExp(`^${name}`) })).toBeInTheDocument();
    }
    expect(within(bar).getByRole("button", { name: "Mouse" })).toHaveFocus();
    expect(within(bar).getByRole("button", { name: "Mouse" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(server.calls).toContain("list"));
    // No empty draft is created just by opening the toolbar.
    expect(server.calls).not.toContain("create");
  });

  it("arrow keys move along the toolbar; Screenshot shows the selection layer and Escape goes back to Mouse", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Live feedback" }));
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Screenshot" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Screenshot" })).toHaveAttribute("aria-pressed", "true");
    const layer = screen.getByRole("application", { name: /drag a box/i });
    expect(layer).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("application")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mouse" })).toHaveAttribute("aria-pressed", "true");
  });

  it("Leave keeps the draft and returns focus to the header button", async () => {
    const { user } = setup();
    const button = screen.getByRole("button", { name: "Live feedback" });
    await user.click(button);
    await user.click(screen.getByRole("button", { name: /leave feedback mode/i }));
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  it("Done opens the form; a note without a screenshot is prefilled from the page and needs a note to submit", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Live feedback" }));
    await user.click(screen.getByRole("button", { name: /^Done/ }));
    const dialog = screen.getByRole("dialog", { name: "Review feedback" });
    expect(within(dialog).getByText(/Nothing in this draft yet/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Add a note without a screenshot" }));
    const note = await within(dialog).findByRole("textbox", { name: "Note" });
    await waitFor(() => expect(note).toHaveFocus());
    expect(server.calls).toEqual(expect.arrayContaining(["create", "add"]));
    const saved = server.batch!.items[0]!;
    expect(saved).toMatchObject({ note: NO_NOTE, route: "#/apps/units", area: { app: "units", part: null } });
    expect(within(dialog).getByText("No screenshot")).toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: "Area" })).toHaveValue("units");

    // An empty note blocks the submit and says which item.
    await user.click(within(dialog).getByRole("button", { name: "Submit 1 item" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Item 1 needs a note.");
    expect(note).toHaveAttribute("aria-invalid", "true");
    expect(server.calls).not.toContain("submit");

    await user.type(note, "Sample note for a test");
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Area" }), "other");
    await user.type(within(dialog).getByRole("textbox", { name: "Part (optional)" }), "Sample part");
    await user.click(within(dialog).getByRole("button", { name: "Submit 1 item" }));

    await within(dialog).findByText(/went to the Commons loop/);
    expect(screen.getByRole("dialog", { name: "Feedback sent" })).toBeInTheDocument();
    expect(server.calls.filter((c) => c.startsWith("patch")).length).toBeGreaterThan(0);
    expect(server.calls.at(-1)).toBe("submit");
    expect(server.batch!.items[0]).toMatchObject({
      note: "Sample note for a test",
      area: { app: "other", part: "Sample part" },
    });
    expect(await within(dialog).findByText("Waiting for the loop")).toBeInTheDocument();
    // Failed and rejected batches: the state label, and "Needs you" plus the note when the loop asks.
    expect(within(dialog).getByText("Failed")).toBeInTheDocument();
    expect(within(dialog).getByText("Rejected")).toBeInTheDocument();
    expect(within(dialog).getAllByText("Needs you")).toHaveLength(1);
    expect(within(dialog).getByText(/plan failed 3 times/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });

  it("loads the draft from the server and shows its count on Done", async () => {
    server.batch = {
      id: "fbb_00000000000000bb",
      status: "draft",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      submittedAt: null,
      inbox: null,
      items: [
        {
          id: "fbi_0000000000000001",
          batchId: "fbb_00000000000000bb",
          position: 1,
          note: "Sample note",
          area: { app: "units", part: null },
          route: "#/apps/units",
          viewport: "mobile",
          screenshot: { bytes: 1, width: 10, height: 10, sha256: "0".repeat(64) },
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
      ],
    };
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Live feedback" }));
    expect(await screen.findByRole("button", { name: /^Done 1 item/ })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 item in your draft.");
    await user.click(screen.getByRole("button", { name: /^Done/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Mobile")).toBeInTheDocument();
    expect(await within(dialog).findByRole("img", { name: "Screenshot for item 1" })).toBeInTheDocument();
  });
});
