import { describe, expect, it } from "vitest";
import { analysePosting } from "./extract";
import { matchResume } from "./match";
import { parseResume } from "./resume";
import { SAMPLE_POSTING, SAMPLE_RESUME } from "./sample.fixture";

const coverage = matchResume(SAMPLE_RESUME, analysePosting(SAMPLE_POSTING));
const covered = (id: string) => coverage.covered.find((c) => c.keyword.id === id);

describe("matchResume on the samples", () => {
  it("scores the overlap as a percentage", () => {
    expect(coverage.score).toBeGreaterThan(20);
    expect(coverage.score).toBeLessThan(60);
  });

  it("lists what is covered with where it appears", () => {
    expect(covered("docker")?.places[0]).toEqual({
      section: "Experience",
      line: 12,
      excerpt: "Moved the team's services to Docker and set up CI/CD with GitHub Actions.",
    });
    expect(covered("python")?.places.map((p) => p.section)).toEqual(["Summary", "Projects", "Skills"]);
  });

  it("is alias-aware: 'Mentored' covers mentoring, 'B.S.' covers a Bachelor's", () => {
    expect(covered("mentoring")).toBeDefined();
    expect(covered("degree-bachelor")?.places[0].section).toBe("Education");
  });

  it("lists what is missing", () => {
    const missing = coverage.missing.map((c) => c.keyword.id);
    expect(missing).toEqual(expect.arrayContaining(["kubernetes", "terraform", "aws", "go", "aws-saa"]));
    expect(missing).not.toContain("docker");
  });

  it("counts a higher degree as covering a lower one", () => {
    const result = matchResume(
      "EDUCATION\nMaster of Science in Physics",
      analysePosting("Bachelor's degree required"),
    );
    expect(result.score).toBe(100);
  });

  it("weights required items more than preferred ones", () => {
    const posting = analysePosting("Requirements\n- Kubernetes\nNice to have\n- Terraform");
    expect(matchResume("Kubernetes", posting).score).toBe(67);
    expect(matchResume("Terraform", posting).score).toBe(33);
  });

  it("has no score when the posting gives nothing to match", () => {
    expect(matchResume(SAMPLE_RESUME, analysePosting("")).score).toBeNull();
  });
});

describe("parseResume", () => {
  const parsed = parseResume(SAMPLE_RESUME);

  it("finds the standard sections", () => {
    expect(parsed.sections.map((s) => s.kind)).toEqual([
      "header",
      "summary",
      "experience",
      "projects",
      "skills",
      "education",
    ]);
    expect(parsed.upperHeadings).toBe(true);
    expect(parsed.bullet).toBe("- ");
  });

  it("finds each experience entry and where its bullets end", () => {
    expect(parsed.entries).toEqual([
      { line: 8, label: "Software Engineer, Northwind Labs · Mar 2021 – Present", insertAfter: 12 },
      { line: 14, label: "Junior Developer, Bluefin Studio · 06/2018 – 02/2021", insertAfter: 17 },
    ]);
  });
});
