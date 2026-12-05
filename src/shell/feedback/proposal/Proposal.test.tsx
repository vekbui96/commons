import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as ApiModule from "../api";
import type * as CaptureModule from "../capture";
import type { Batch, BatchSummary, Item, Proposal } from "../api";
import { FeedbackRoot } from "../FeedbackRoot";
import { setFeedbackActive } from "../store";
import { useDraft } from "../useDraft";
import { ProposeRow } from "./ProposeRow";
import { openProposal } from "./store";

// The API module is replaced by an in-memory store of batches. Fixture text is obviously fake.
const server = vi.hoisted(() => ({
  batches: [] as Batch[],
  calls: [] as { op: string; body?: unknown }[],
}));

vi.mock("../api", async (importOriginal) => {
  const real = await importOriginal<typeof ApiModule>();
  const now = "2026-01-01T00:00:00Z";
  const find = (id: string) => server.batches.find((b) => b.id === id)!;
  return {
    ...real,
    listDrafts: vi.fn(async (): Promise<BatchSummary[]> => {
      server.calls.push({ op: "list" });
      return server.batches
        .filter((b) => b.status === "draft")
        .map(({ items, ...rest }) => ({ ...structuredClone(rest), itemCount: items.length }));
    }),
    getBatch: vi.fn(async (id: string) => structuredClone(find(id))),
    createProposal: vi.fn(async (proposal: Proposal) => {
      server.calls.push({ op: "create", body: { kind: "app-proposal", proposal } });
      const batch: Batch = {
        id: `fbb_00000000000000${String(server.batches.length + 1).padStart(2, "0")}`,
        status: "draft",
        kind: "app-proposal",
        proposal: structuredClone(proposal),
        createdAt: now,
        updatedAt: now,
        submittedAt: null,
        items: [],
        inbox: null,
      };
      server.batches.push(batch);
      return structuredClone(batch);
    }),
    updateProposal: vi.fn(async (id: string, proposal: Proposal) => {
      server.calls.push({ op: "patch-proposal", body: { proposal } });
      find(id).proposal = structuredClone(proposal);
      return structuredClone(find(id));
    }),
    addItem: vi.fn(async (batchId: string, input: ApiModule.ItemInput) => {
      server.calls.push({ op: "add", body: input });
      const batch = find(batchId);
      const n = batch.items.length + 1;
      const item: Item = {
        ...input,
        area: input.area ?? null,
        id: `fbi_00000000000000${String(n).padStart(2, "0")}`,
        batchId,
        position: n,
        screenshot: null,
        createdAt: now,
        updatedAt: now,
      };
      batch.items.push(item);
      return structuredClone(item);
    }),
    putScreenshot: vi.fn(async (batchId: string, itemId: string) => {
      server.calls.push({ op: "png" });
      const item = find(batchId).items.find((i) => i.id === itemId)!;
      item.screenshot = { bytes: 1, width: 10, height: 10, sha256: "0".repeat(64) };
      return structuredClone(item);
    }),
    updateItem: vi.fn(async (batchId: string, itemId: string, patch: Partial<Item>) => {
      server.calls.push({ op: "patch-item", body: patch });
      const item = find(batchId).items.find((i) => i.id === itemId)!;
      Object.assign(item, patch);
      return structuredClone(item);
    }),
    removeItem: vi.fn(),
    getScreenshot: vi.fn(async () => new Blob([new Uint8Array([1])], { type: "image/png" })),
    submitBatch: vi.fn(async (id: string) => {
      server.calls.push({ op: "submit" });
      Object.assign(find(id), { status: "submitted", submittedAt: now });
      return structuredClone(find(id));
    }),
  };
});

vi.mock("../capture", async (importOriginal) => ({
  ...(await importOriginal<typeof CaptureModule>()),
  captureBox: vi.fn(async () => ({ png: new Blob([new Uint8Array([1])], { type: "image/png" }), gaps: [] })),
}));

function setup(visibility: "private" | "public" = "private") {
  const host = document.createElement("div");
  document.body.append(host);
  const user = userEvent.setup();
  render(
    <>
      <ul>
        <ProposeRow visibility={visibility} />
      </ul>
      <FeedbackRoot host={host} />
    </>,
  );
  return { user };
}

const ops = () => server.calls.map((c) => c.op);

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
  server.batches = [];
  server.calls = [];
  localStorage.clear();
  window.location.hash = "#/tab/private";
});

afterEach(() => {
  act(() => {
    openProposal(null);
    setFeedbackActive(false);
  });
});

describe("Propose an app", () => {
  it("says so when the drafts can't be loaded (the form still opens)", async () => {
    const api = await import("../api");
    vi.mocked(api.listDrafts).mockRejectedValueOnce(new TypeError("offline"));
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /Propose a private app/ }));
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/Can't reach the Commons API/);
  });

  it("the dashed row opens the form for its tab's visibility, with focus on Name; Close puts focus back", async () => {
    const { user } = setup("public");
    const row = screen.getByRole("button", { name: /Propose a public app/ });
    await user.click(row);
    const dialog = screen.getByRole("dialog", { name: "Propose a public app" });
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    await waitFor(() => expect(name).toHaveFocus());
    expect(within(dialog).getByRole("textbox", { name: "What it does" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Just me" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(dialog).getByRole("button", { name: "Close (your draft stays)" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(row).toHaveFocus());
    // Opening and closing an empty form saves nothing.
    expect(ops()).not.toContain("create");
  });

  it("won't send without a name and a summary, and says so on the fields", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /Propose a private app/ }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Send proposal" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/Fix the fields/);
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription("Give it a name.");
    expect(within(dialog).getByRole("textbox", { name: "What it does" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await waitFor(() => expect(name).toHaveFocus());
    expect(ops()).not.toContain("create");
    expect(ops()).not.toContain("submit");
  });

  it("sends the proposal with the contract's payload and shows the confirmation", async () => {
    const { user } = setup("private");
    await user.click(screen.getByRole("button", { name: /Propose a private app/ }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Sample app");
    await user.type(within(dialog).getByRole("textbox", { name: "What it does" }), "Does a sample thing.");
    await user.click(within(dialog).getByRole("button", { name: "Recruiters" }));
    await user.type(within(dialog).getByRole("textbox", { name: "Must-have 1" }), "First sample{Enter}");
    await user.type(within(dialog).getByRole("textbox", { name: "Must-have 2" }), "Second sample");
    await user.click(within(dialog).getByRole("button", { name: "+ Add a must-have" }));
    await user.click(within(dialog).getByRole("button", { name: "Send proposal" }));

    expect(
      await within(dialog).findByText("Sent. Claude will write a plan for you to approve in Ops."),
    ).toHaveFocus();
    expect(screen.getByRole("dialog", { name: "Proposal sent" })).toBeInTheDocument();
    const creates = server.calls.filter((c) => c.op === "create");
    const patches = server.calls.filter((c) => c.op === "patch-proposal");
    const final = (patches.at(-1) ?? creates.at(-1))!.body as { proposal: Proposal };
    expect(creates[0]!.body).toMatchObject({ kind: "app-proposal", proposal: { visibility: "private" } });
    expect(final.proposal).toEqual({
      visibility: "private",
      name: "Sample app",
      summary: "Does a sample thing.",
      audience: "recruiters",
      mustHaves: ["First sample", "Second sample"],
    });
    expect(ops().at(-1)).toBe("submit");
    expect(localStorage.getItem("commons.proposal.draft.private")).toBeNull();
  });

  it("Add sketch saves the draft, starts the screenshot tool, and the sketch comes back as a card", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /Propose a private app/ }));
    let dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Add sketch" }));
    // Not before the name and summary are there.
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/before adding a sketch/);
    expect(screen.queryByRole("application")).not.toBeInTheDocument();

    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "Sample app");
    await user.type(within(dialog).getByRole("textbox", { name: "What it does" }), "Does a sample thing.");
    await user.click(within(dialog).getByRole("button", { name: "Add sketch" }));
    const layer = await screen.findByRole("application", { name: /drag a box/i });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(ops()).toContain("create");

    // Escape goes back to the form, focus on Add sketch.
    await user.keyboard("{Escape}");
    dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Add sketch" })).toHaveFocus());

    // Enter captures the whole screen.
    await user.click(within(dialog).getByRole("button", { name: "Add sketch" }));
    expect(await screen.findByRole("application")).toHaveFocus();
    expect(layer).not.toBeInTheDocument();
    await user.keyboard("{Enter}");
    dialog = await screen.findByRole("dialog");
    const note = await within(dialog).findByRole("textbox", { name: "What sketch 1 shows (optional)" });
    await waitFor(() => expect(note).toHaveFocus());
    expect(await within(dialog).findByRole("img", { name: "Sketch 1" })).toBeInTheDocument();
    const added = server.calls.find((c) => c.op === "add")!.body as Record<string, unknown>;
    expect(added).toEqual({ note: "", area: null, route: "#/tab/private", viewport: "desktop" });

    // A sketch's note may stay empty (the contract allows ""); its note is saved when given.
    await user.type(note, "Sample sketch note");
    await user.click(within(dialog).getByRole("button", { name: "Send proposal" }));
    await within(dialog).findByText(/Sent\./);
    expect(server.calls).toContainEqual({ op: "patch-item", body: { note: "Sample sketch note" } });
  });

  it("reopens the saved draft for that visibility, and the feedback toolbar ignores proposal drafts", async () => {
    server.batches.push({
      id: "fbb_00000000000000cc",
      status: "draft",
      kind: "app-proposal",
      proposal: {
        visibility: "private",
        name: "Saved sample",
        summary: "Saved summary",
        audience: "anyone",
        mustHaves: ["Kept line"],
      },
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      submittedAt: null,
      items: [],
      inbox: null,
    });
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /Propose a private app/ }));
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByDisplayValue("Saved sample")).toBeInTheDocument();
    expect(within(dialog).getByRole("textbox", { name: "Must-have 1" })).toHaveValue("Kept line");
    expect(within(dialog).getByRole("button", { name: "Anyone" })).toHaveAttribute("aria-pressed", "true");

    let draft: ReturnType<typeof useDraft> | null = null;
    function Probe() {
      draft = useDraft();
      return null;
    }
    render(<Probe />);
    await act(async () => {
      await draft!.load();
    });
    expect(draft!.batch).toBeNull();
  });
});
