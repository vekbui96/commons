import { describe, expect, it } from "vitest";
import { analysePosting } from "./extract";
import { modelFromAny, modelFromPlain } from "./fromText";
import { parseResume } from "./resume";
import { SAMPLE_POSTING, SAMPLE_RESUME, SAMPLE_TEMPLATE } from "./sample";
import { tailor } from "./tailor";
import { skillLineFor } from "./tailorModel";
import { parseTemplate, serializeTemplate } from "./template";

const lines = SAMPLE_TEMPLATE.split("\n");
const lineOf = (text: string) => lines.indexOf(text);

describe("template input in the keyword step", () => {
  const parsed = parseResume(SAMPLE_TEMPLATE);

  it("reads ## sections and offers each role or group as a target", () => {
    expect(parsed.markdown).toBe(true);
    expect(parsed.sections.map((s) => [s.kind, s.heading])).toEqual([
      ["header", ""],
      ["summary", "Summary"],
      ["skills", "Technical Skills"],
      ["experience", "Professional Experience"],
      ["projects", "Projects"],
      ["education", "Education"],
      ["certifications", "Licenses & Certifications"],
    ]);
    expect(parsed.entries.map((e) => e.label)).toEqual([
      "Northwind Labs | Software Engineer · Platform & APIs",
      "Northwind Labs | Software Engineer · Team",
      "Bluefin Studio | Junior Developer",
    ]);
    expect(parsed.entries[0].line).toBe(lineOf("#### Platform & APIs"));
  });

  it("finds the same keywords as the plain-text version of the resume", () => {
    const plain = tailor(SAMPLE_RESUME, SAMPLE_POSTING);
    const md = tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING);
    const covered = (r: typeof md) => r.coverage.covered.map((c) => c.keyword.id).sort();
    expect(covered(md)).toEqual(
      expect.arrayContaining(covered(plain).filter((id) => id !== "degree-bachelor")),
    );
    expect(md.checks.find((c) => c.id === "headings")?.status).toBe("pass");
  });
});

describe("the tailored draft on the model", () => {
  const base = tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING);

  it("is the resume unchanged (as template markdown) with no Yes answers", () => {
    expect(base.draft.text).toBe(SAMPLE_TEMPLATE.trimEnd());
    expect(base.draft.insertions).toEqual([]);
  });

  it("puts a bullet under the chosen group and merges skills into the matching labelled line", () => {
    const team = `entry:${lineOf("#### Team")}` as const;
    const result = tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING, {
      kubernetes: { choice: "yes", detail: "ran the staging cluster on k8s", target: team },
      go: { choice: "yes", detail: "", target: "skills" },
      terraform: { choice: "no", detail: "", target: "skills" },
    });
    const model = parseTemplate(result.draft.text).resume;
    const northwind = model.sections[2].entries[0];
    expect(northwind.groups[1].blocks.at(-1)).toEqual({
      kind: "bullet",
      text: "Ran the staging cluster on Kubernetes.",
    });
    expect(northwind.groups[0].blocks).toHaveLength(2);
    const skills = model.sections[1].blocks;
    expect(skills[0]).toMatchObject({ label: "Languages", items: expect.arrayContaining(["Go"]) });
    expect(skills[2]).toMatchObject({
      label: "Cloud & DevOps",
      items: expect.arrayContaining(["Kubernetes"]),
    });
    expect(result.draft.skillsAdded).toEqual(["Kubernetes", "Go"]);
    expect(result.draft.text).not.toContain("Terraform");
    expect(result.draftCoverage.score).toBeGreaterThan(base.coverage.score!);
  });

  it("adds certifications to their section and keeps the rest of the text as written", () => {
    const question = base.questions.find((q) => q.keyword.kind === "certification");
    expect(question).toBeDefined();
    const withCert = tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING, {
      [question!.id]: { choice: "yes", detail: "", target: "certifications" },
    });
    expect(withCert.draft.text).toContain(`- Example Cloud Practitioner\n- ${question!.keyword.asWritten}`);
    expect(withCert.draft.text.split("## Licenses")[0]).toBe(SAMPLE_TEMPLATE.split("## Licenses")[0]);
  });

  it("falls back to the first role when a target no longer exists", () => {
    const result = tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING, {
      kubernetes: { choice: "yes", detail: "ran clusters", target: "entry:999" },
    });
    const model = parseTemplate(result.draft.text).resume;
    expect(model.sections[2].entries[0].groups[0].blocks.at(-1)).toMatchObject({ kind: "bullet" });
  });
});

describe("skillLineFor", () => {
  const skills = parseTemplate(SAMPLE_TEMPLATE)
    .resume.sections[1].blocks.filter((b) => b.kind === "skills")
    .map((b) => b as Extract<typeof b, { kind: "skills" }>);
  const kw = (text: string) => analysePosting(`Requirements: ${text}`).skills[0];

  it("matches the dictionary category to a label, else the last line", () => {
    expect(skillLineFor(kw("Go"), skills)?.label).toBe("Languages");
    expect(skillLineFor(kw("Terraform"), skills)?.label).toBe("Cloud & DevOps");
    expect(skillLineFor(kw("Cypress"), skills)?.label).toBe("Testing");
    expect(skillLineFor(kw("Go"), [])).toBeNull();
  });
});

describe("plain text to the model", () => {
  it("reads the plain sample: header, roles with dates, bullets, skills", () => {
    const model = modelFromPlain(SAMPLE_RESUME);
    expect(model.header).toMatchObject({
      name: "Jordan Avery",
      headline: "Software Engineer",
      email: "jordan.avery@example.com",
      phone: "(555) 010-0142",
      location: "Portland, OR",
    });
    const exp = model.sections.find((s) => s.heading === "EXPERIENCE")!;
    expect(exp.entries.map((e) => [e.heading, e.dates, e.blocks.length])).toEqual([
      ["Software Engineer, Northwind Labs", "Mar 2021 – Present", 3],
      ["Junior Developer, Bluefin Studio", "06/2018 – 02/2021", 2],
    ]);
    expect(model.sections.find((s) => s.heading === "SKILLS")?.blocks[0]).toMatchObject({
      kind: "paragraph",
    });
  });

  it("picks the template parser for template text", () => {
    expect(modelFromAny(SAMPLE_TEMPLATE).sections).toHaveLength(6);
    expect(serializeTemplate(modelFromAny(SAMPLE_TEMPLATE))).toBe(SAMPLE_TEMPLATE);
  });
});
