import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { resetReachability, resetSession } from "@/api/client";
import { SAMPLE_POSTING, SAMPLE_RESUME, SAMPLE_TEMPLATE } from "../sample";
import { parseTemplate } from "../template";
import { tailor } from "../tailor";
import { makeApi } from "./api";
import { buildNewJob } from "./payload";
import { sectionsFromModel } from "./structure";
import { detail, fact, mockApi, question, status, summary, version } from "./mockApi";
import PrivateAi from "./PrivateAi";
import type { AiStatus, JobDetail, NewJob } from "./types";
import { useAiStatus } from "./useAiStatus";

const source = {
  resume: SAMPLE_RESUME,
  posting: SAMPLE_POSTING,
  result: tailor(SAMPLE_RESUME, SAMPLE_POSTING),
  answers: {},
};

function renderAi() {
  return render(<PrivateAi base="" tailorView={<p>Tailor steps</p>} source={source} />);
}

async function open(view: "Jobs" | "Questions" | "My context") {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${view}`) }));
}

beforeEach(() => {
  resetReachability();
  resetSession();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("status polling", () => {
  function fakeApi(fn: () => Promise<AiStatus>) {
    return { ...makeApi(""), status: vi.fn(fn) };
  }

  it("polls every 3 s while busy, every 30 s when idle", async () => {
    vi.useFakeTimers();
    let current = status({ queued: 1 });
    const api = fakeApi(async () => current);
    renderHook(() => useAiStatus(api));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(api.status).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(api.status).toHaveBeenCalledTimes(2);
    current = status({ queued: 0 });
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(api.status).toHaveBeenCalledTimes(3);
    await act(() => vi.advanceTimersByTimeAsync(29_000));
    expect(api.status).toHaveBeenCalledTimes(3);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(api.status).toHaveBeenCalledTimes(4);
  });

  it("keeps polling slowly after a failed request", async () => {
    vi.useFakeTimers();
    const api = fakeApi(() => Promise.reject(new TypeError("offline")));
    const { result } = renderHook(() => useAiStatus(api));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.failed).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(api.status).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(27_000));
    expect(api.status).toHaveBeenCalledTimes(2);
  });

  it("refetches the job list when changeSeq changes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
    let seq = 1;
    const api = mockApi({
      "GET status": () => status({ queued: 1, changeSeq: seq }),
      "GET jobs": () => ({ jobs: [summary()], counts: { ready: 1 } }),
    });
    renderAi();
    await open("Jobs");
    await screen.findByText("Backend Engineer at Example Widgets");
    const before = api.of("GET", "jobs").length;
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(api.of("GET", "jobs")).toHaveLength(before);
    seq = 2;
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await waitFor(() => expect(api.of("GET", "jobs")).toHaveLength(before + 1));
  });
});

describe("job list", () => {
  it("shows state chips with counts, queue position, wait reason and today's runs", async () => {
    mockApi({
      "GET status": () =>
        status({
          runner: { installed: false },
          queued: 2,
          waitReason: "runner_not_installed",
          counts: { queued: 2, ready: 1 },
          today: { runs: 0, cap: 10, resetsAt: "" },
        }),
      "GET jobs": () => ({
        jobs: [
          summary({
            id: "j_1",
            state: "queued",
            phase: "analyse",
            queuePosition: 1,
            waitReason: "runner_not_installed",
          }),
          summary({
            id: "j_2",
            state: "queued",
            phase: "analyse",
            queuePosition: 2,
            waitReason: "runner_not_installed",
            company: "Other Co",
          }),
          summary({ id: "j_3", state: "ready", versions: 2, company: "Third Co" }),
          summary({ id: "j_4", state: "archived", company: "Old Co" }),
        ],
        counts: { queued: 2, ready: 1, archived: 1 },
      }),
    });
    renderAi();
    await open("Jobs");
    expect(await screen.findByText(/rewrite runner isn't installed/)).toBeInTheDocument();
    const chips = screen.getByRole("group", { name: "Filter by state" });
    expect(within(chips).getByRole("button", { name: "All 3" })).toHaveAttribute("aria-pressed", "true");
    expect(within(chips).getByRole("button", { name: "Queued 2" })).toBeInTheDocument();
    expect(within(chips).getByRole("button", { name: "Ready 1" })).toBeInTheDocument();
    expect(screen.getByText("#1 in queue, analyse next. Runner not installed")).toBeInTheDocument();
    expect(screen.getByText("#2 in queue, analyse next. Runner not installed")).toBeInTheDocument();
    expect(screen.queryByText(/Old Co/)).not.toBeInTheDocument();
    expect(screen.getByText("0 of 10")).toBeInTheDocument();

    fireEvent.click(within(chips).getByRole("button", { name: "Archived 1" }));
    expect(screen.getByText(/Old Co/)).toBeInTheDocument();
    expect(screen.queryByText(/Third Co/)).not.toBeInTheDocument();
  });

  it("shows the phase and active run while running", async () => {
    mockApi({
      "GET status": () =>
        status({ active: { jobId: "j_1", phase: "rewrite", since: "" }, counts: { rewriting: 1 } }),
      "GET jobs": () => ({
        jobs: [summary({ id: "j_1", state: "rewriting", phase: "rewrite" })],
        counts: { rewriting: 1 },
      }),
    });
    renderAi();
    await open("Jobs");
    expect(await screen.findByText("Running: rewrite", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText("Running: rewrite", { selector: "span" })).toBeInTheDocument();
  });

  it("has a friendly empty state", async () => {
    mockApi({ "GET status": () => status(), "GET jobs": () => ({ jobs: [], counts: {} }) });
    renderAi();
    await open("Jobs");
    expect(await screen.findByText(/No jobs yet/)).toBeInTheDocument();
  });

  it("says so when the service isn't answering, and Tailor still shows", async () => {
    mockApi({});
    renderAi();
    expect(screen.getByText("Tailor steps")).toBeInTheDocument();
    await open("Jobs");
    expect(await screen.findByText(/rewrite service isn't answering yet/)).toBeInTheDocument();
  });

  it("shows the connect note when the API can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("offline"))),
    );
    renderAi();
    await open("Jobs");
    expect(await screen.findByTestId("needs-api")).toBeInTheDocument();
  });
});

describe("Rewrite with AI", () => {
  it("sends the keyword result as a job and opens it", async () => {
    const api = mockApi({
      "GET status": () => status(),
      "POST jobs": () => [201, { jobs: [summary({ id: "j_new", state: "queued" })] }],
      "GET jobs": () => ({
        jobs: [summary({ id: "j_new", state: "queued", queuePosition: 1 })],
        counts: { queued: 1 },
      }),
      "GET jobs/j_new": () => ({ job: detail({ id: "j_new", state: "queued", queuePosition: 1 }) }),
    });
    renderAi();
    fireEvent.change(await screen.findByLabelText("Company (optional)"), {
      target: { value: "Harbor and Pine" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Rewrite with AI" }));
    await waitFor(() => expect(api.of("POST", "jobs")).toHaveLength(1));
    const call = api.of("POST", "jobs")[0]!;
    expect(call.token).toBe("tok-1");
    const job = (call.body as { jobs: Record<string, unknown>[] }).jobs[0]!;
    expect(job.company).toBe("Harbor and Pine");
    expect(job).toHaveProperty("draft.sections");
    expect((job.questions as { key: string }[]).length).toBeGreaterThan(0);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Backend Engineer at Example Widgets" }),
    ).toBeInTheDocument();
  });

  it("sends several postings at once", async () => {
    const api = mockApi({
      "GET status": () => status(),
      "POST jobs": () => [201, { jobs: [summary({ id: "j_a" }), summary({ id: "j_b" })] }],
      "GET jobs": () => ({ jobs: [], counts: {} }),
    });
    renderAi();
    fireEvent.click(await screen.findByText("Add several postings (up to 10)"));
    fireEvent.change(screen.getByLabelText("Posting 1"), { target: { value: SAMPLE_POSTING } });
    fireEvent.click(screen.getByRole("button", { name: "Add another posting" }));
    fireEvent.change(screen.getByLabelText("Posting 2"), {
      target: { value: `${SAMPLE_POSTING}\nAlso Go.` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send 2 jobs" }));
    await waitFor(() => expect(api.of("POST", "jobs")).toHaveLength(1));
    expect((api.of("POST", "jobs")[0]!.body as { jobs: unknown[] }).jobs).toHaveLength(2);
  });
});

describe("questions inbox", () => {
  function inboxJob(over: Partial<JobDetail> = {}) {
    return detail({
      id: "j_q",
      state: "needs_answers",
      openQuestions: 2,
      questions: [
        question({ id: "q1" }),
        question({
          id: "q2",
          topic: "Kubernetes",
          prompt: "Have you run Kubernetes?",
          status: "context",
          answer: { has: true, text: "home cluster" },
          factId: "f_1",
        }),
        question({
          id: "q3",
          topic: "On-call",
          prompt: "Were you on call?",
          origin: "feedback",
          proposedAnswer: "Weekly on-call for two years",
        }),
      ],
      ...over,
    });
  }

  function setup() {
    return mockApi({
      "GET status": () => status({ counts: { needs_answers: 1 } }),
      "GET jobs?state=needs_answers": () => ({
        jobs: [summary({ id: "j_q", state: "needs_answers" })],
        counts: {},
      }),
      "GET jobs/j_q": () => ({ job: inboxJob() }),
      "POST jobs/j_q/answers": () => ({ job: inboxJob() }),
      "POST jobs/j_q/rewrite-now": () => ({ job: inboxJob({ state: "queued", phase: "rewrite" }) }),
    });
  }

  it("shows a badge and answers for this job only", async () => {
    const api = setup();
    renderAi();
    // An API without openQuestions: the badge falls back to jobs waiting for answers.
    expect(await screen.findByRole("button", { name: /^Questions\W+1 open$/ })).toBeInTheDocument();
    await open("Questions");
    const q1 = (await screen.findByText("Have you used PostgreSQL?", { selector: "p" })).closest("li")!;
    fireEvent.click(within(q1).getByLabelText("Yes"));
    fireEvent.change(within(q1).getByLabelText(/Details/), { target: { value: "3 years" } });
    fireEvent.click(within(q1).getByLabelText(/Use for this job only/));
    fireEvent.click(within(q1).getByRole("button", { name: "Save answer" }));
    await waitFor(() => expect(api.of("POST", "jobs/j_q/answers")).toHaveLength(1));
    expect(api.of("POST", "jobs/j_q/answers")[0]!.body).toEqual({
      answers: [{ id: "q1", has: true, text: "3 years", save: false }],
    });
    expect(api.of("POST", "jobs/j_q/answers")[0]!.token).toBe("tok-1");
  });

  it("counts open questions, not jobs, when the API reports them", async () => {
    mockApi({
      "GET status": () => status({ counts: { needs_answers: 1 }, openQuestions: 3 }),
    });
    renderAi();
    expect(await screen.findByRole("button", { name: /^Questions\W+3 open$/ })).toBeInTheDocument();
  });

  it("shows saved-context answers with an Override", async () => {
    const api = setup();
    renderAi();
    await open("Questions");
    const q2 = (await screen.findByText("Have you run Kubernetes?")).closest("li")!;
    expect(within(q2).getByText("Answered from your saved context")).toBeInTheDocument();
    expect(within(q2).getByText(/Yes: home cluster/)).toBeInTheDocument();
    fireEvent.click(within(q2).getByRole("button", { name: "Override" }));
    fireEvent.click(within(q2).getByLabelText("No"));
    fireEvent.click(within(q2).getByRole("button", { name: "Save answer" }));
    await waitFor(() =>
      expect(api.of("POST", "jobs/j_q/answers")[0]!.body).toEqual({
        answers: [{ id: "q2", has: false, text: "home cluster" }],
      }),
    );
  });

  it("confirms a proposed answer from feedback in one tap", async () => {
    const api = setup();
    renderAi();
    await open("Questions");
    const q3 = (await screen.findByText("Were you on call?")).closest("li")!;
    expect(within(q3).getByText("Weekly on-call for two years")).toBeInTheDocument();
    fireEvent.click(within(q3).getByRole("button", { name: "Confirm" }));
    await waitFor(() =>
      expect(api.of("POST", "jobs/j_q/answers")[0]!.body).toEqual({
        answers: [{ id: "q3", has: true, text: "Weekly on-call for two years" }],
      }),
    );
  });

  it("Rewrite now queues the job and clears it from the inbox", async () => {
    const api = setup();
    renderAi();
    await open("Questions");
    await screen.findByText("Have you used PostgreSQL?", { selector: "p" });
    fireEvent.click(screen.getByRole("button", { name: "Rewrite now" }));
    await waitFor(() => expect(api.of("POST", "jobs/j_q/rewrite-now")).toHaveLength(1));
    expect(api.of("POST", "jobs/j_q/rewrite-now")[0]!.body).toBeUndefined();
    await waitFor(() =>
      expect(screen.queryByText("Have you used PostgreSQL?", { selector: "p" })).not.toBeInTheDocument(),
    );
    expect(await screen.findByText(/You're all caught up/)).toBeInTheDocument();
  });
});

describe("job detail", () => {
  function readyJob(over: Partial<JobDetail> = {}) {
    return detail({
      id: "j_r",
      state: "ready",
      currentVersion: 2,
      revisions: 1,
      maxRevisions: 5,
      versions: [version(1), version(2)],
      ...over,
    });
  }

  function setup(extra: Record<string, () => unknown> = {}) {
    return mockApi({
      "GET status": () => status(),
      "GET jobs": () => ({
        jobs: [summary({ id: "j_r", state: "ready", versions: 2 })],
        counts: { ready: 1 },
      }),
      "GET jobs/j_r": () => ({ job: readyJob() }),
      ...extra,
    });
  }

  async function openJob() {
    renderAi();
    await open("Jobs");
    fireEvent.click(await screen.findByRole("button", { name: /Backend Engineer at Example Widgets/ }));
    return screen.findByRole("heading", { level: 3, name: "Version 2" });
  }

  it("lists versions with kind, feedback and model, and renders text as text", async () => {
    setup();
    await openJob();
    expect(screen.getByText("“Shorter summary”")).toBeInTheDocument();
    expect(screen.getAllByText(/claude-opus-5-5/).length).toBeGreaterThan(0);
    expect(screen.getByText("Engineer, version 2. <b>not bold</b>")).toBeInTheDocument();
    expect(document.querySelector(".rta-doc b")).toBeNull();
    expect(screen.getByText("Year not found in your resume or answers")).toBeInTheDocument();
    expect(screen.getByText(/only in the posting/)).toBeInTheDocument();
    expect(screen.getByText("(Not in your resume)")).toBeInTheDocument();
    expect(screen.getByText("(from My context)")).toBeInTheDocument();
    expect(screen.getByText("1 of 5")).toBeInTheDocument();
  });

  it("downloads any version as template markdown and as a PDF on the original structure", async () => {
    const sections = sectionsFromModel(parseTemplate(SAMPLE_TEMPLATE).resume);
    setup({
      "GET jobs/j_r": () => ({
        job: readyJob({
          versions: [version(1), version(2, { result: { ...version(2).result, sections } })],
          input: { ...detail().input, resume: { text: SAMPLE_TEMPLATE, roles: [] } },
        }),
      }),
    });
    const blobs: Blob[] = [];
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: vi.fn((b: Blob) => {
          blobs.push(b);
          return "blob:v";
        }),
        revokeObjectURL: vi.fn(),
      }),
    );
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    await openJob();
    fireEvent.click(screen.getByRole("button", { name: "Download .md" }));
    const md = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blobs[0]);
    });
    expect(md).toBe(SAMPLE_TEMPLATE);
    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(names).toContain("Jordan_Avery_Resume_Example_Widgets.pdf"), {
      timeout: 5000,
    });
    expect(blobs.at(-1)?.type).toBe("application/pdf");
  });

  it("shows entry warnings in plain words and styles structured lines by kind", async () => {
    const v2 = version(2);
    setup({
      "GET jobs/j_r": () => ({
        job: readyJob({
          versions: [
            version(1),
            {
              ...v2,
              result: {
                ...v2.result,
                sections: [
                  {
                    id: "experience",
                    heading: "Experience",
                    lines: ["Acme | Engineer", "2021-2024", "- Built things."],
                    kinds: ["entry", "dates", "bullet"],
                    intro: [],
                    skills: [],
                    entries: [
                      {
                        ref: "acme",
                        heading: "Acme | Engineer",
                        dates: "2021-2024",
                        bullets: ["Built things."],
                        groups: [],
                      },
                    ],
                  },
                ],
              },
              warnings: [
                {
                  kind: "entry_changed",
                  value: "Acme",
                  sectionId: "experience",
                  note: "heading: Engineer; dates: 2020-2024; group: Infra",
                },
                {
                  kind: "entry_unknown",
                  value: "Made Up Corp",
                  sectionId: "experience",
                  note: "not in the resume",
                },
              ],
            },
          ],
        }),
      }),
    });
    await openJob();
    expect(screen.getByText("An entry's heading, dates or groups changed")).toBeInTheDocument();
    expect(
      screen.getByText(/heading lost "Engineer"; dates were "2020-2024"; group "Infra" isn't in your resume/),
    ).toBeInTheDocument();
    expect(screen.getByText("An entry that isn't in your resume")).toBeInTheDocument();
    expect(screen.getByText("Acme | Engineer", { selector: "p" })).toHaveAttribute("data-kind", "entry");
    expect(screen.getByText("2021-2024", { selector: "p" })).toHaveAttribute("data-kind", "dates");
  });

  it("makes an older version current and shows a per-section diff", async () => {
    const api = setup({
      "POST jobs/j_r/versions/1/current": () => ({ job: readyJob({ currentVersion: 1 }) }),
      "GET jobs/j_r/diff?from=1&to=2": () => ({
        diff: {
          from: 1,
          to: 2,
          sections: [
            {
              id: "summary",
              change: "changed",
              from: version(1).result.sections[0],
              to: version(2).result.sections[0],
            },
            {
              id: "skills",
              change: "same",
              from: version(1).result.sections[1],
              to: version(2).result.sections[1],
            },
          ],
        },
      }),
    });
    await openJob();
    fireEvent.click(screen.getByRole("button", { name: "Make v1 current" }));
    await waitFor(() => expect(api.of("POST", "jobs/j_r/versions/1/current")).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    const diff = await screen.findByRole("list", { name: "Changes from version 1 to 2" });
    expect(within(diff).getByText("changed")).toBeInTheDocument();
    expect(within(diff).getByText("same")).toBeInTheDocument();
  });

  it("sends feedback with sections", async () => {
    const api = setup({
      "POST jobs/j_r/feedback": () => ({ job: readyJob({ state: "queued", phase: "revise" }) }),
    });
    await openJob();
    fireEvent.change(screen.getByLabelText("What should change?"), {
      target: { value: "Lead with platform work" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Summary" }));
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    await waitFor(() =>
      expect(api.of("POST", "jobs/j_r/feedback")[0]!.body).toEqual({
        text: "Lead with platform work",
        sections: ["summary"],
      }),
    );
  });

  it("handles the revision cap and raises the limit", async () => {
    const api = setup({
      "POST jobs/j_r/redo": () => [409, { ok: false, error: "revision_cap", revisions: 5, maxRevisions: 5 }],
      "PATCH jobs/j_r": () => ({ job: readyJob({ maxRevisions: 10, revisions: 5 }) }),
    });
    await openJob();
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    expect(await screen.findByText(/has used 5 of 5 revisions/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Redo" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Revision limit"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Raise limit" }));
    await waitFor(() => expect(api.of("PATCH", "jobs/j_r")[0]!.body).toEqual({ maxRevisions: 10 }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Redo" })).toBeEnabled());
  });

  it("retries a failed job, showing its error", async () => {
    const failed = readyJob({ state: "failed", error: "timeout", versions: [], currentVersion: null });
    const api = setup({
      "GET jobs/j_r": () => ({ job: failed }),
      "POST jobs/j_r/retry": () => ({ job: { ...failed, state: "queued", error: null } }),
    });
    renderAi();
    await open("Jobs");
    fireEvent.click(await screen.findByRole("button", { name: /Backend Engineer/ }));
    expect(await screen.findByText(/took too long/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark done" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(api.of("POST", "jobs/j_r/retry")).toHaveLength(1));
  });

  it("confirms Delete on the page before deleting", async () => {
    const api = setup({ "DELETE jobs/j_r": () => ({ ok: true }) });
    await openJob();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(api.of("DELETE", "jobs/j_r")).toHaveLength(0);
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/can't be undone/);
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete it" }));
    await waitFor(() => expect(api.of("DELETE", "jobs/j_r")).toHaveLength(1));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { level: 3, name: "Version 2" })).not.toBeInTheDocument(),
    );
  });
});

describe("my context", () => {
  it("lists facts with aliases and source job, and handles a duplicate", async () => {
    const api = mockApi({
      "GET status": () => status(),
      "GET facts": () => ({ facts: [fact()] }),
      "POST facts": () => [409, { ok: false, error: "fact_conflict", factId: "f_aaaaaaaaaaaa" }],
      "PATCH facts/f_aaaaaaaaaaaa": () => ({ fact: fact({ text: "4 years" }) }),
    });
    renderAi();
    await open("My context");
    expect(await screen.findByText("Also matches: postgres, sql")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open that job" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a fact" }));
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "Postgres" } });
    fireEvent.click(screen.getByRole("button", { name: "Save fact" }));
    await waitFor(() =>
      expect(api.of("POST", "facts")[0]!.body).toEqual({
        topic: "Postgres",
        aliases: [],
        has: true,
        text: "",
      }),
    );
    expect(await screen.findByText(/already have a saved fact/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit “PostgreSQL” instead" }));
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "4 years" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(api.of("PATCH", "facts/f_aaaaaaaaaaaa")[0]!.body).toEqual({
        topic: "PostgreSQL",
        aliases: ["postgres", "sql"],
        has: true,
        text: "4 years",
      }),
    );
  });
});

describe("creating jobs on an API from before structured sections", () => {
  const job = buildNewJob({
    resume: SAMPLE_TEMPLATE,
    posting: SAMPLE_POSTING,
    result: tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING),
  });
  const long = {
    ...job,
    draft: {
      sections: job.draft.sections.map((s) =>
        s.id === "experience" ? { ...s, lines: Array.from({ length: 70 }, (_, i) => `- b${i}`) } : s,
      ),
    },
  };

  it("sends the structured job once when the API takes it", async () => {
    const api = mockApi({ "POST jobs": () => [201, { jobs: [summary()] }] });
    await makeApi("").createJobs([long]);
    expect(api.of("POST", "jobs")).toHaveLength(1);
    const sent = (api.of("POST", "jobs")[0]!.body as { jobs: NewJob[] }).jobs[0]!;
    expect(sent.resume.header?.email).toBe("jordan.avery@example.com");
    expect(sent.draft.sections.find((s) => s.id === "experience")!.entries!.length).toBeGreaterThan(0);
  });

  it("resends in the old shape (60-line sections) when the old line limit refuses it", async () => {
    let n = 0;
    const api = mockApi({
      "POST jobs": () =>
        n++ === 0
          ? [413, { error: "input_too_large", field: "jobs[0].draft.sections[3].lines", max: 60 }]
          : [201, { jobs: [summary()] }],
    });
    const res = await makeApi("").createJobs([long]);
    expect(res.jobs).toHaveLength(1);
    const [, second] = api.of("POST", "jobs");
    const sections = (second!.body as { jobs: NewJob[] }).jobs[0]!.draft.sections;
    expect(sections.every((s) => s.lines.length <= 60 && s.entries === undefined)).toBe(true);
    expect(sections.map((s) => s.id)).toContain("experience-2");
  });

  it("does not retry other refusals", async () => {
    const api = mockApi({
      "POST jobs": () => [
        413,
        { error: "input_too_large", field: "jobs[0].draft.sections[3].lines", max: 200 },
      ],
    });
    await expect(makeApi("").createJobs([long])).rejects.toMatchObject({ status: 413 });
    expect(api.of("POST", "jobs")).toHaveLength(1);
  });
});
