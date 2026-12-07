import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { resetReachability, resetSession } from "@/api/client";
import { Consulting } from "./App";
import { makeApi } from "./api";
import { DealForm } from "./DealForm";
import { createFakeConsulting, fakeFetch, type FakeConsulting } from "./fakeConsulting";

const TODAY = "2026-12-05";
let fake: FakeConsulting;

type Call = [string, RequestInit | undefined];
const calls = () => (fetch as unknown as { mock: { calls: Call[] } }).mock.calls;
const writes = () =>
  calls()
    .filter(([, init]) => init?.method && init.method !== "GET")
    .map(([url, init]) => ({
      what: `${init?.method} ${new URL(url, "http://x").pathname.replace("/api/apps/consulting/", "")}`,
      body: typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined,
    }));

function setup(path = "/apps/consulting") {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Consulting api={makeApi("")} today={TODAY} />
    </MemoryRouter>,
  );
  return { user };
}

const dealId = (title: string) => [...fake.deals.values()].find((d) => d.title === title)!.id;

beforeEach(() => {
  fake = createFakeConsulting({ today: TODAY });
  fake.seed();
  vi.stubGlobal("fetch", vi.fn(fakeFetch(fake)));
  vi.spyOn(window, "confirm").mockReturnValue(true);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetReachability();
  resetSession();
});

describe("consulting", () => {
  it("shows the summary strip, the backup note and Today, sending the local date", async () => {
    setup();
    const summary = await screen.findByRole("region", { name: "Summary" });
    expect(within(summary).getByText("Open deals").nextElementSibling).toHaveTextContent("5");
    expect(within(summary).getByText(/No offsite backup yet/)).toBeInTheDocument();
    expect(within(summary).getByText("Owed to you").nextElementSibling).toHaveTextContent("$225");
    const today = screen.getByRole("region", { name: "Today" });
    expect(within(today).getByRole("heading", { name: /^Overdue/ })).toBeInTheDocument();
    expect(within(today).getByRole("heading", { name: /^Due today/ })).toBeInTheDocument();
    expect(within(today).getByRole("heading", { name: /^No next step/ })).toBeInTheDocument();
    const urls = calls().map(([u]) => u);
    expect(urls).toContain(`/api/apps/consulting/today?date=${TODAY}`);
    expect(urls).toContain(`/api/apps/consulting/summary?date=${TODAY}`);
  });

  it("pipeline: every open stage, deals flagged without a next step, closed ones folded", async () => {
    setup();
    const lead = await screen.findByRole("region", { name: /^Lead/ });
    const card = within(lead).getByText("Inventory sheet cleanup").closest("article")!;
    expect(within(card).getByText("No next step")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /^Talking/ })).toHaveTextContent("Overdue");
    expect(screen.getByRole("region", { name: /^Proposal sent/ })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /^Active/ })).toBeInTheDocument();
    expect(screen.getByText(/Closed deals/)).toBeInTheDocument();
  });

  it("moves a deal with POST /deals/:id/stage", async () => {
    const { user } = setup();
    await user.selectOptions(await screen.findByLabelText("Stage of Patient intake forms"), "talking");
    await waitFor(() =>
      expect(writes()).toContainEqual({
        what: `POST deals/${dealId("Patient intake forms")}/stage`,
        body: { stage: "talking" },
      }),
    );
    expect(await screen.findByRole("region", { name: /^Talking/ })).toHaveTextContent("Patient intake forms");
  });

  it("lost asks for a one-tap reason plus an optional note", async () => {
    const { user } = setup();
    await user.selectOptions(await screen.findByLabelText("Stage of Booking system"), "lost");
    const dialog = await screen.findByRole("dialog", { name: "Why was it lost?" });
    expect(writes()).toEqual([]);
    await user.type(within(dialog).getByLabelText("Note (optional)"), "Went with a bigger agency");
    await user.click(within(dialog).getByRole("button", { name: "Price" }));
    await waitFor(() =>
      expect(writes()).toContainEqual({
        what: `POST deals/${dealId("Booking system")}/stage`,
        body: { stage: "lost", lostReason: "price", lostNote: "Went with a bigger agency" },
      }),
    );
    expect(fake.deals.get(dealId("Booking system"))!.stage).toBe("lost");
  });

  it("cancelling the lost dialog keeps the deal where it was", async () => {
    const { user } = setup();
    await user.selectOptions(await screen.findByLabelText("Stage of Booking system"), "lost");
    await user.click(await screen.findByRole("button", { name: "Keep it open" }));
    expect(writes()).toEqual([]);
    expect(screen.getByLabelText("Stage of Booking system")).toHaveValue("proposal_sent");
  });

  it("client page: details, deals and the notes timeline; adding a note", async () => {
    const pottery = [...fake.clients.values()][0]!;
    const { user } = setup(`/apps/consulting?client=${pottery.id}`);
    expect(await screen.findByRole("heading", { name: pottery.name, level: 2 })).toBeInTheDocument();
    expect(screen.getByText("Referral from a friend")).toBeInTheDocument();
    expect(screen.getByText("Website refresh")).toBeInTheDocument();
    const notes = screen.getByRole("list", { name: "Notes" });
    expect(within(notes).getAllByRole("listitem")[0]).toHaveTextContent("Decision");
    await user.selectOptions(screen.getByLabelText("Kind"), "call");
    await user.type(screen.getByLabelText("What happened"), "Asked about timing");
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await waitFor(() =>
      expect(writes()).toContainEqual({
        what: "POST notes",
        body: { clientId: pottery.id, kind: "call", body: "Asked about timing" },
      }),
    );
    expect(
      await within(screen.getByRole("list", { name: "Notes" })).findByText("Asked about timing"),
    ).toBeInTheDocument();
  });

  it("deal page: history, engagement totals, time in whole minutes, invoices", async () => {
    const { user } = setup(`/apps/consulting?deal=${dealId("Website refresh")}`);
    expect(await screen.findByRole("heading", { name: "Website refresh", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Stage history" })).toHaveTextContent("Created as Lead");
    const eng = await screen.findByRole("region", { name: "Website build" });
    expect(within(eng).getByText("Hourly, $90.00 per hour", { exact: false })).toBeInTheDocument();
    expect(within(eng).getByText("Owed").nextElementSibling).toHaveTextContent("$225.00");

    await user.type(within(eng).getByLabelText("Hours"), "1:15");
    await user.click(within(eng).getByRole("button", { name: "Add time" }));
    await waitFor(() =>
      expect(writes()).toContainEqual({
        what: "POST time",
        body: { engagementId: expect.stringMatching(/^en_/), date: TODAY, minutes: 75 },
      }),
    );
    await waitFor(() =>
      expect(within(eng).getByText("Hours worked").nextElementSibling).toHaveTextContent("7.25 h"),
    );

    await user.type(within(eng).getByLabelText("Invoice number"), "S-2026-003");
    await user.type(within(eng).getByLabelText("Amount (USD)"), "300");
    await user.click(within(eng).getByRole("button", { name: "Record invoice" }));
    await waitFor(() =>
      expect(writes()).toContainEqual({
        what: "POST invoices",
        body: {
          engagementId: expect.stringMatching(/^en_/),
          number: "S-2026-003",
          issuedDate: TODAY,
          amountCents: 30000,
          paidDate: null,
        },
      }),
    );
    await user.click(await within(eng).findByRole("button", { name: "Paid today S-2026-002" }));
    await waitFor(() =>
      expect(within(eng).getByText("Owed").nextElementSibling).toHaveTextContent("$300.00"),
    );
  });

  it("offers only the server's allowed stage moves, and notes default to kind other", async () => {
    const pottery = [...fake.clients.values()][0]!;
    const { user } = setup(`/apps/consulting?client=${pottery.id}`);
    expect(await screen.findByRole("heading", { name: pottery.name, level: 2 })).toBeInTheDocument();
    const kind = screen.getByLabelText("Kind");
    expect(kind).toHaveValue("other");
    expect([...kind.querySelectorAll("option")].map((o) => o.value)).toEqual([
      "call",
      "email",
      "decision",
      "other",
    ]);
    await user.type(screen.getByLabelText("What happened"), "Quick check-in");
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await waitFor(() =>
      expect(writes()).toContainEqual({
        what: "POST notes",
        body: { clientId: pottery.id, kind: "other", body: "Quick check-in" },
      }),
    );
  });

  it("the stage picker lists only nextStages; new deals never start in Active", async () => {
    setup();
    const select = await screen.findByLabelText("Stage of Booking system");
    const values = [...select.querySelectorAll("option")].map((o) => o.value);
    expect(values).toEqual(["proposal_sent", "talking", "active", "lost"]);
    cleanup();
    render(
      <DealForm clients={[{ id: "c001-sample", name: "Sample" }]} onSave={vi.fn()} onCancel={vi.fn()} />,
    );
    const stages = [...screen.getByLabelText("Stage").querySelectorAll("option")].map((o) => o.value);
    expect(stages).toEqual(["lead", "talking", "proposal_sent"]);
  });

  it("engagements only on an active or done deal; a 409 deal_not_active is explained", async () => {
    const { user } = setup(`/apps/consulting?deal=${dealId("Booking system")}`);
    expect(await screen.findByText(/start once the deal is Active/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start engagement" })).toBeNull();

    // The page thinks it's active, but the server says it isn't (moved elsewhere).
    await user.selectOptions(screen.getByLabelText("Stage"), "active");
    await user.click(await screen.findByRole("button", { name: "Start engagement" }));
    fake.deals.get(dealId("Booking system"))!.stage = "talking";
    await user.type(screen.getByLabelText("Rate per hour (USD)"), "100");
    await user.click(screen.getByRole("button", { name: "Start engagement" }));
    expect(await screen.findByText(/Engagements start once the deal is Active./)).toBeInTheDocument();
  });
});
