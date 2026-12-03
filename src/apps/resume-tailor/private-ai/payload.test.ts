import { describe, expect, it } from "vitest";
import { parseResume } from "../resume";
import { SAMPLE_POSTING, SAMPLE_RESUME, SAMPLE_TEMPLATE } from "../sample";
import { tailor } from "../tailor";
import { CAN, errorText, isBusy, jobProgress, versionMarkdown, versionText, waitText } from "./labels";
import { status, summary } from "./mockApi";
import { buildNewJob, draftSections, jobFromPosting, legacyJob, rolesOf, sendProblem } from "./payload";
import { FAST_POLL_MS, pollDelay, SLOW_POLL_MS } from "./useAiStatus";

describe("newJob payload", () => {
  const result = tailor(SAMPLE_RESUME, SAMPLE_POSTING);

  it("reads roles: employer, title and dates", () => {
    expect(rolesOf(parseResume(SAMPLE_RESUME))).toEqual([
      { employer: "Northwind Labs", title: "Software Engineer", dates: "Mar 2021 – Present" },
      { employer: "Bluefin Studio", title: "Junior Developer", dates: "06/2018 – 02/2021" },
    ]);
  });

  it("splits the draft into sections with unique ids and no blank lines", () => {
    const sections = draftSections(result.draft.text);
    expect(sections.map((s) => s.id)).toEqual([
      "header",
      "summary",
      "experience",
      "projects",
      "skills",
      "education",
    ]);
    expect(sections.every((s) => s.lines.every((l) => l.trim() !== ""))).toBe(true);
    expect(sections[2]!.heading).toBe("EXPERIENCE");
  });

  it("keeps a long section whole up to 200 lines, and splits over that", () => {
    const text = (n: number) => `SKILLS\n${Array.from({ length: n }, (_, i) => `- skill ${i}`).join("\n")}`;
    expect(draftSections(text(130)).map((s) => [s.id, s.lines.length])).toEqual([["skills", 130]]);
    expect(draftSections(text(210)).map((s) => [s.id, s.lines.length])).toEqual([
      ["skills", 200],
      ["skills-2", 10],
    ]);
  });

  it("splits sections at 60 lines with unique ids for an API from before structured sections", () => {
    const job = buildNewJob({
      resume: SAMPLE_TEMPLATE,
      posting: SAMPLE_POSTING,
      result: tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING),
    });
    const long = {
      ...job.draft.sections[1]!,
      id: "experience",
      lines: Array.from({ length: 130 }, (_, i) => `- b ${i}`),
    };
    const legacy = legacyJob({
      ...job,
      draft: { sections: [long, { id: "experience-2", heading: "X", lines: ["a"] }] },
    });
    expect(legacy.draft.sections.map((s) => [s.id, s.heading, s.lines.length])).toEqual([
      ["experience", long.heading, 60],
      ["experience-2", "", 60],
      ["experience-3", "", 10],
      ["experience-2-2", "X", 1],
    ]);
    expect(legacy.draft.sections.every((s) => Object.keys(s).sort().join() === "heading,id,lines")).toBe(
      true,
    );
    expect(legacy.resume).toBe(job.resume);
  });

  it("sends the posting, resume, keywords, coverage, draft and gap questions with key and aliases", () => {
    const k8s = result.questions.find((q) => q.keyword.label === "Kubernetes")!;
    const job = buildNewJob({
      resume: SAMPLE_RESUME,
      posting: SAMPLE_POSTING,
      result,
      answers: { [k8s.id]: { choice: "yes", detail: "  ran a home cluster  ", target: "skills" } },
      company: " Harbor and Pine ",
    });
    expect(job.company).toBe("Harbor and Pine");
    expect(job.title).toBe("Senior Platform Engineer");
    expect(job.posting).toBe(SAMPLE_POSTING.trim());
    expect(job.resume.roles).toHaveLength(2);
    expect(job.keywords.matched.length).toBeGreaterThan(0);
    expect(job.keywords.missing).toContain("Kubernetes");
    expect(job.coverage).toEqual({ score: result.coverage.score, draftScore: result.draftCoverage.score });
    const q = job.questions.find((x) => x.topic === "Kubernetes")!;
    expect(q.key).toBe(k8s.keyword.id);
    expect(q.aliases.length).toBeGreaterThan(0);
    expect(q.aliases.length).toBeLessThanOrEqual(20);
    expect(q.answer).toEqual({ has: true, text: "ran a home cluster" });
    expect(job.questions.filter((x) => x.answer)).toHaveLength(1);
  });

  it("maps No to has:false and leaves skipped questions unanswered", () => {
    const [a, b] = result.questions;
    const job = buildNewJob({
      resume: SAMPLE_RESUME,
      posting: SAMPLE_POSTING,
      result,
      answers: {
        [a!.id]: { choice: "no", detail: "", target: "skills" },
        [b!.id]: { choice: "skip", detail: "", target: "skills" },
      },
    });
    expect(job.questions[0]!.answer).toEqual({ has: false, text: "" });
    expect(job.questions[1]!.answer).toBeUndefined();
  });

  it("builds batch jobs from a bare posting", () => {
    const job = jobFromPosting(SAMPLE_RESUME, SAMPLE_POSTING, "", "Platform role");
    expect(job.title).toBe("Platform role");
    expect(job.draft.sections.length).toBeGreaterThan(1);
  });

  it("explains what's missing before sending", () => {
    expect(sendProblem("", SAMPLE_POSTING)).toMatch(/resume/);
    expect(sendProblem(SAMPLE_RESUME, "short")).toMatch(/posting/);
    expect(sendProblem(SAMPLE_RESUME, SAMPLE_POSTING)).toBeNull();
  });
});

describe("labels and polling", () => {
  it("polls every 3 s while anything is queued or running, else every 30 s", () => {
    expect(pollDelay(null)).toBe(SLOW_POLL_MS);
    expect(pollDelay(status())).toBe(SLOW_POLL_MS);
    expect(pollDelay(status({ queued: 1 }))).toBe(FAST_POLL_MS);
    expect(pollDelay(status({ active: { jobId: "j", phase: "rewrite", since: "" } }))).toBe(FAST_POLL_MS);
    expect(isBusy(status({ queued: 2 }))).toBe(true);
  });

  it("says why a job waits, in plain words", () => {
    expect(waitText("runner_not_installed")).toBe("Runner not installed");
    expect(waitText("budget_hold")).toBe("Budget hold");
    expect(waitText("daily_cap")).toBe("Daily cap reached");
    expect(waitText("runner_unavailable")).toMatch(/Runner unavailable/);
    expect(waitText(null)).toBe("Waiting its turn");
    expect(
      jobProgress(summary({ state: "queued", phase: "analyse", queuePosition: 2, waitReason: "daily_cap" })),
    ).toBe("#2 in queue, analyse next. Daily cap reached");
    expect(errorText("timeout")).toMatch(/3 minutes/);
    expect(errorText("something_new")).toMatch(/something_new/);
  });

  it("allows actions only in the contract's states", () => {
    expect(CAN.cancel("rewriting")).toBe(true);
    expect(CAN.cancel("ready")).toBe(false);
    expect(CAN.archive("failed")).toBe(true);
    expect(CAN.archive("queued")).toBe(false);
    expect(CAN.feedback("done")).toBe(true);
    expect(CAN.retry("failed")).toBe(true);
    expect(CAN.rewriteNow("ready")).toBe(false);
  });

  it("exports a version as text and Markdown", () => {
    const sections = [
      { id: "header", heading: "", lines: ["Jordan Avery", "Engineer"] },
      { id: "skills", heading: "SKILLS", lines: ["- TypeScript"] },
    ];
    expect(versionText(sections)).toBe("Jordan Avery\nEngineer\n\nSKILLS\n- TypeScript");
    expect(versionMarkdown(sections)).toBe("# Jordan Avery\nEngineer  \n\n## SKILLS\n- TypeScript");
  });
});
