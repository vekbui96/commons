import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetSession } from "@/api/client";
import { Inbox } from "./Inbox";
import { WorkViewScreen } from "./App";
import { sampleView } from "./fixture";
import { parseView } from "./view";

// Poll fast in tests: every 10 ms, give up after 100 ms.
vi.mock("./view", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ACTION_POLL_MS: 10,
  ACTION_WAIT_MS: 100,
}));

const URL_ACTIONS = "/api/apps/loops/actions";

type Answer = [number, unknown];

/** Session + the two action endpoints; `status` answers each poll in turn (the last one repeats). */
function stubApi(post: Answer, status: Answer[] = [[200, { status: "pending" }]]) {
  let polls = 0;
  const fn = vi.fn().mockImplementation((url: string) => {
    let answer: Answer = [404, { error: "not_found" }];
    if (url === "/api/session") answer = [200, { ok: true, login: "me", csrfToken: "t" }];
    else if (url === URL_ACTIONS) answer = post;
    else if (url.startsWith(`${URL_ACTIONS}/`)) answer = status[Math.min(polls++, status.length - 1)]!;
    return Promise.resolve(new Response(JSON.stringify(answer[1]), { status: answer[0] }));
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function posted(fn: ReturnType<typeof vi.fn>) {
  const call = fn.mock.calls.find((c) => c[0] === URL_ACTIONS);
  return call ? (JSON.parse((call[1] as RequestInit).body as string) as Record<string, unknown>) : null;
}

const items = () => parseView(sampleView(Date.now())).inbox;
/** The card for an issue number. */
const card = (issue: number) =>
  within(screen.getAllByTestId("lq-ask").find((el) => (el.textContent ?? "").includes(`#${issue} `))!);

afterEach(() => {
  resetSession();
  vi.unstubAllGlobals();
});

describe("inbox", () => {
  it("lists what waits on Ve at the top of the page, with kind, link, question and what it blocks", () => {
    render(<WorkViewScreen view={parseView(sampleView(Date.now()))} />);
    const inbox = screen.getByTestId("lq-inbox");
    expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent("Waiting on you5");
    expect(within(inbox).getAllByTestId("lq-ask")).toHaveLength(5);
    const deploy = card(214);
    expect(deploy.getByText("Deploy check")).toBeInTheDocument();
    expect(deploy.getByText("Pauses portfolio deploys")).toBeInTheDocument();
    expect(deploy.getByRole("link", { name: /214 Contact form/ })).toHaveAttribute(
      "href",
      "https://github.com/vekbui96/solid-website/issues/214",
    );
    expect(deploy.getByText(/waiting for 1 h/)).toBeInTheDocument();
    expect(card(59).getByText("Blocks nothing")).toBeInTheDocument();
    expect(card(377).getByText("Review")).toBeInTheDocument();
  });

  it("renders a countdown item's options in the hub's order, Hold first, and sends hold", async () => {
    const fn = stubApi([202, { requestId: "r-h" }], [[200, { status: "applied", detail: "" }]]);
    render(<Inbox items={items()} now={Date.now()} base="" />);
    const c = card(221);
    expect(c.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Hold",
      "Approve now",
      "Approve with a note",
      "Close",
    ]);
    expect(c.getByTestId("lq-ask-auto")).toHaveTextContent(
      /^Builds automatically in 23 h unless you hold it \(.+\)\.$/,
    );
    await userEvent.setup().click(c.getByRole("button", { name: "Hold" }));
    expect(posted(fn)).toEqual({ inboxId: "inb_auto221", action: "hold" });
    expect(await c.findByText(/won't build unless you approve it/)).toBeInTheDocument();
  });

  it("uses the hub's label for an auto-stopped approve, with no countdown", () => {
    render(<Inbox items={items()} now={Date.now()} base="" />);
    const c = card(218);
    expect(c.getAllByRole("button").map((b) => b.textContent)).toEqual(["Approve (as yours)", "Close"]);
    expect(c.queryByTestId("lq-ask-auto")).toBeNull();
    expect(card(377).queryByTestId("lq-ask-auto")).toBeNull();
  });

  it("shows the empty state", () => {
    render(<Inbox items={[]} now={Date.now()} />);
    expect(screen.getByTestId("lq-inbox-empty")).toHaveTextContent("Nothing waiting on you.");
  });

  it("sends a plain option, disables the card while pending, and reports done", async () => {
    const fn = stubApi(
      [202, { requestId: "r-1" }],
      [
        [200, { status: "pending" }],
        [200, { status: "applied", detail: "" }],
      ],
    );
    const onApplied = vi.fn();
    render(<Inbox items={items()} now={Date.now()} onApplied={onApplied} base="" />);
    const c = card(59);
    await userEvent.setup().click(c.getByRole("button", { name: "Retry" }));
    expect(c.getByTestId("lq-ask-status")).toHaveTextContent("Sent…");
    expect(c.getByRole("button", { name: "Close" })).toBeDisabled();
    expect(await c.findByText(/back in the queue/)).toBeInTheDocument();
    expect(c.queryByRole("button", { name: "Close" })).toBeNull();
    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(posted(fn)).toEqual({ inboxId: "inb_failed59", action: "retry" });
    const post = fn.mock.calls.find((call) => call[0] === URL_ACTIONS)![1] as RequestInit;
    expect((post.headers as Record<string, string>)["X-Commons-Action"]).toBe("1");
  });

  it("opens a textarea for options that need text and sends it", async () => {
    const fn = stubApi(
      [202, { requestId: "r-2" }],
      [[200, { status: "rejected", detail: "already handled" }]],
    );
    render(<Inbox items={items()} now={Date.now()} base="" />);
    const user = userEvent.setup();
    const c = card(377);
    await user.click(c.getByRole("button", { name: "Approve with a note" }));
    const box = c.getByRole("textbox", { name: "Approve with a note" });
    expect(box).toHaveAttribute("maxLength", "2000");
    expect(c.getByRole("button", { name: "Send" })).toBeDisabled();
    await user.type(box, "Keep it to the scan screen.");
    await user.click(c.getByRole("button", { name: "Send" }));
    expect(await c.findByText(/already handled/)).toBeInTheDocument();
    expect(c.getByText("Rejected:")).toBeInTheDocument();
    expect(posted(fn)).toEqual({
      inboxId: "inb_review377",
      action: "approve-note",
      text: "Keep it to the scan screen.",
    });
    // A rejection leaves the options usable again.
    expect(c.getByRole("button", { name: "Approve" })).toBeEnabled();
  });

  it("asks before a destructive option, and Keep it sends nothing", async () => {
    const fn = stubApi([202, { requestId: "r-3" }]);
    render(<Inbox items={items()} now={Date.now()} base="" />);
    const user = userEvent.setup();
    const c = card(214);
    await user.click(c.getByRole("button", { name: "Roll back" }));
    expect(c.getByText(/Roll back portfolio's last deploy/)).toBeInTheDocument();
    await user.click(c.getByRole("button", { name: "Keep it" }));
    expect(posted(fn)).toBeNull();
    await user.click(c.getByRole("button", { name: "Roll back" }));
    await user.click(
      within(c.getByRole("group", { name: "Confirm" })).getByRole("button", { name: "Roll back" }),
    );
    // Pending past the deadline: still pending, check later.
    expect(await c.findByText(/Still pending,/)).toBeInTheDocument();
    expect(c.getByRole("button", { name: "Check again" })).toBeInTheDocument();
    expect(posted(fn)).toEqual({ inboxId: "inb_deploy214", action: "rollback" });
  });

  it("holds every option back after the hourly limit until Retry-After", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) =>
        Promise.resolve(
          url === "/api/session"
            ? new Response(JSON.stringify({ ok: true, login: "me", csrfToken: "t" }))
            : new Response(JSON.stringify({ ok: false, error: "rate_limited" }), {
                status: 429,
                headers: { "Retry-After": "30" },
              }),
        ),
      ),
    );
    render(<Inbox items={items()} now={Date.now()} base="" />);
    const c = card(59);
    await userEvent.setup().click(c.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(c.getByTestId("lq-ask-status")).toHaveTextContent(
        "limit of 30 actions an hour. Try again in a minute.",
      ),
    );
    expect(card(377).getByRole("button", { name: "Approve" })).toBeDisabled();
  });

  it("says when actions aren't switched on yet", async () => {
    stubApi([503, { ok: false, error: "inbox_unavailable" }]);
    render(<Inbox items={items()} now={Date.now()} base="" />);
    const c = card(59);
    await userEvent.setup().click(c.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(c.getByTestId("lq-ask-status")).toHaveTextContent("The hub isn't accepting actions yet"),
    );
    expect(c.getByRole("button", { name: "Retry" })).toBeEnabled();
  });

  it("keeps showing an answered item after the hub drops it from the inbox", async () => {
    stubApi([202, { requestId: "r-4" }], [[200, { status: "applied" }]]);
    const all = items();
    const { rerender } = render(<Inbox items={all} now={Date.now()} base="" />);
    const c = card(59);
    await userEvent.setup().click(c.getByRole("button", { name: "Retry" }));
    await c.findByText(/back in the queue/);
    rerender(<Inbox items={all.filter((i) => i.id !== "inb_failed59")} now={Date.now()} base="" />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Waiting on you4");
    expect(card(59).getByText(/back in the queue/)).toBeInTheDocument();
  });

  it("shows parked jobs folded under the board", () => {
    render(<WorkViewScreen view={parseView(sampleView(Date.now(), "live"))} />);
    const parked = within(screen.getByTestId("lq-parked"));
    expect(parked.getByText(/waiting on you, not in line/)).toBeInTheDocument();
    expect(parked.getByText("Waiting on you")).toBeInTheDocument();
    expect(screen.getByTestId("lq-next")).toHaveTextContent("Refill proposals");
  });
});
