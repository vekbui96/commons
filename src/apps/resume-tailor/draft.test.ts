import { describe, expect, it } from "vitest";
import { buildBullet, skillsInLine, tidyDetail, toMarkdown } from "./draft";
import { analysePosting, type Keyword } from "./extract";
import { SAMPLE_POSTING, SAMPLE_RESUME } from "./sample.fixture";
import { tailor } from "./tailor";

const kubernetes: Keyword = analysePosting("Requirements: Kubernetes").skills[0];

describe("buildBullet", () => {
  it("uses the posting's wording in place of the user's alias", () => {
    expect(buildBullet(kubernetes, "yes, I moved our staging services to k8s and halved deploy time.")).toBe(
      "Moved our staging services to Kubernetes and halved deploy time.",
    );
  });

  it("adds the posting's wording when the answer does not name it", () => {
    expect(buildBullet(kubernetes, "ran the staging cluster for two teams")).toBe(
      "Ran the staging cluster for two teams using Kubernetes.",
    );
  });

  it("leaves a placeholder when there are no details", () => {
    expect(buildBullet(kubernetes, "")).toBe("Used Kubernetes to [what you did, and the result].");
  });

  it("writes certifications as a plain line", () => {
    const cert = analysePosting("AWS Certified Solutions Architect preferred").certifications[0];
    expect(buildBullet(cert, "earned 2024")).toBe("AWS Certified Solutions Architect: earned 2024");
  });

  it("tidies answers", () => {
    expect(tidyDetail("  - Yes: I led the move.  ")).toBe("led the move");
  });
});

describe("the tailored draft", () => {
  const base = tailor(SAMPLE_RESUME, SAMPLE_POSTING);
  const entry = base.questions.find((q) => q.id === "kubernetes")!.defaultTarget;

  it("asks one question per missing item, in the posting's wording", () => {
    expect(base.questions.map((q) => q.id)).toEqual(base.coverage.missing.map((m) => m.keyword.id));
    expect(base.questions.find((q) => q.id === "kubernetes")?.prompt).toBe(
      "The posting asks for Kubernetes. Have you used it? Where, and what did you do?",
    );
    expect(entry).toBe("entry:8");
  });

  it("adds nothing without a Yes", () => {
    const result = tailor(SAMPLE_RESUME, SAMPLE_POSTING, {
      kubernetes: { choice: "no", detail: "", target: entry },
      terraform: { choice: "skip", detail: "", target: "skills" },
    });
    expect(result.draft.text).toBe(SAMPLE_RESUME);
    expect(result.draft.insertions).toEqual([]);
  });

  it("puts a confirmed bullet under the chosen entry and the skill in Skills", () => {
    const result = tailor(SAMPLE_RESUME, SAMPLE_POSTING, {
      kubernetes: { choice: "yes", detail: "moved staging services to k8s", target: entry },
    });
    const lines = result.draft.text.split("\n");
    expect(lines[13]).toBe("- Moved staging services to Kubernetes.");
    expect(lines[14]).toBe("");
    expect(result.draft.text).toContain("Git, Jest, Kubernetes");
    expect(result.draft.skillsAdded).toEqual(["Kubernetes"]);
    expect(result.draftCoverage.score).toBeGreaterThan(result.coverage.score!);
  });

  it("creates a missing section in the resume's heading style", () => {
    const result = tailor(SAMPLE_RESUME, SAMPLE_POSTING, {
      "aws-saa": { choice: "yes", detail: "2024", target: "certifications" },
    });
    expect(result.draft.text.endsWith("\n\nCERTIFICATIONS\n- AWS Certified Solutions Architect: 2024")).toBe(
      true,
    );
  });

  it("adds to Skills only when asked to, for a phrase", () => {
    const result = tailor(SAMPLE_RESUME, SAMPLE_POSTING, {
      terraform: { choice: "yes", detail: "", target: "skills" },
    });
    expect(result.draft.text).toContain("Jest, Terraform");
    expect(result.draft.text).not.toContain("Used Terraform");
  });

  it("suggests reordering skills and mirroring the title", () => {
    expect(base.draft.suggestions.map((s) => s.id)).toEqual(["reorder-skills", "mirror-title"]);
    expect(base.draft.suggestions[0].value?.startsWith("Docker, Python, PostgreSQL")).toBe(true);
    expect(base.draft.suggestions[1].value).toBe("Senior Platform Engineer");
  });

  it("is one structured result", () => {
    expect(Object.keys(base).sort()).toEqual(
      ["answers", "checks", "coverage", "draft", "draftCoverage", "keywords", "questions", "version"].sort(),
    );
    expect(base.version).toBe(1);
  });
});

describe("helpers", () => {
  it("reads a Skills line with or without a label", () => {
    expect(skillsInLine("Languages: Go, Python; SQL")).toEqual(["Go", "Python", "SQL"]);
    expect(skillsInLine("- React | Vue")).toEqual(["React", "Vue"]);
  });

  it("turns the draft into Markdown", () => {
    expect(toMarkdown("Jordan Avery\nEngineer\n\nSKILLS\nGo, Python\n\nEXPERIENCE\n• Built things")).toBe(
      "# Jordan Avery\nEngineer  \n\n## SKILLS\nGo, Python  \n\n## EXPERIENCE\n- Built things",
    );
  });
});
