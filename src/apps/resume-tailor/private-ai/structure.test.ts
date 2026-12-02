import { describe, expect, it } from "vitest";
import { modelFromPlain } from "../fromText";
import { SAMPLE_POSTING, SAMPLE_RESUME, SAMPLE_TEMPLATE } from "../sample";
import { tailor } from "../tailor";
import { parseTemplate, serializeTemplate, stripLines } from "../template";
import { buildNewJob } from "./payload";
import { looseKey, modelFromSections, rolesFromModel, sectionsFromModel } from "./structure";
import type { Section } from "./types";

const model = parseTemplate(SAMPLE_TEMPLATE).resume;

describe("model -> contract sections", () => {
  const sections = sectionsFromModel(model);

  it("writes a header section, then each section's plain lines in reading order", () => {
    expect(sections.map((s) => s.id)).toEqual([
      "header",
      "summary",
      "skills",
      "experience",
      "projects",
      "education",
      "certifications",
    ]);
    expect(sections[0]).toEqual({
      id: "header",
      heading: "",
      lines: [
        "Jordan Avery",
        "Software Engineer | Web Platforms & APIs",
        "Portland, OR | jordan.avery@example.com | (555) 010-0142 | example.com/jordan-avery",
      ],
    });
    expect(sections[2].lines[0]).toBe("Languages: JavaScript, TypeScript, Python, SQL");
    expect(sections[3].lines.slice(0, 4)).toEqual([
      "Northwind Labs | Software Engineer",
      "Mar 2021 – Present",
      "Platform & APIs",
      "- Built REST APIs in Node.js and PostgreSQL serving 2 million requests a day.",
    ]);
    expect(JSON.stringify(sections)).not.toMatch(/\*\*|^#/m);
  });

  it("lists the roles as employer, title and dates", () => {
    expect(rolesFromModel(model)).toEqual([
      { employer: "Northwind Labs", title: "Software Engineer", dates: "Mar 2021 – Present" },
      { employer: "Bluefin Studio", title: "Junior Developer", dates: "Jun 2018 – Feb 2021" },
    ]);
  });

  it("is what a template job sends: model roles and model-ordered draft sections", () => {
    const result = tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING);
    const job = buildNewJob({ resume: SAMPLE_TEMPLATE, posting: SAMPLE_POSTING, result });
    expect(job.resume.roles[0]).toEqual({
      employer: "Northwind Labs",
      title: "Software Engineer",
      dates: "Mar 2021 – Present",
    });
    expect(job.draft.sections).toEqual(sections);
  });
});

describe("AI version -> model", () => {
  it("gives the same resume back when the version leaves the lines alone", () => {
    const back = modelFromSections(sectionsFromModel(model), model);
    expect(back.notes).toEqual([]);
    expect(stripLines(back.resume)).toEqual(stripLines(model));
    expect(serializeTemplate(back.resume)).toBe(SAMPLE_TEMPLATE);
  });

  it("matches reworded role lines and groups, keeps the original dates and restores bullets", () => {
    const version: Section[] = [
      { id: "header", heading: "", lines: ["Jordan Avery", "Senior Platform Engineer | Web Platforms"] },
      { id: "summary", heading: "Summary", lines: ["Platform-minded engineer with 6 years of experience."] },
      {
        id: "experience",
        heading: "Professional Experience",
        lines: [
          "Northwind Labs — Software Engineer",
          "March 2021 to Present",
          "Platform & APIs",
          "Built REST APIs in Node.js and PostgreSQL.",
          "• Moved services to Docker.",
          "Bluefin Studio, Junior Developer",
          "Jun 2018 – Feb 2021",
          "- Built React front ends.",
        ],
      },
      { id: "experience-2", heading: "", lines: ["- Wrote unit tests with Jest."] },
      { id: "skills", heading: "Technical Skills", lines: ["Languages: TypeScript, Python, Go"] },
    ];
    const { resume, notes } = modelFromSections(version, model);
    expect(notes).toEqual([]);
    expect(resume.header.headline).toBe("Senior Platform Engineer | Web Platforms");
    expect(resume.header.email).toBe("jordan.avery@example.com");
    expect(resume.sections.map((s) => s.heading)).toEqual([
      "Summary",
      "Professional Experience",
      "Technical Skills",
    ]);
    expect(resume.sections[0].blocks).toEqual([
      { kind: "paragraph", text: "Platform-minded engineer with 6 years of experience." },
    ]);
    const [northwind, bluefin] = resume.sections[1].entries;
    expect(northwind).toMatchObject({
      heading: "Northwind Labs | Software Engineer",
      dates: "Mar 2021 – Present",
    });
    expect(northwind.groups).toEqual([
      {
        name: "Platform & APIs",
        blocks: [
          { kind: "bullet", text: "Built REST APIs in Node.js and PostgreSQL." },
          { kind: "bullet", text: "Moved services to Docker." },
        ],
      },
    ]);
    expect(bluefin.heading).toBe("Bluefin Studio | Junior Developer");
    expect(bluefin.blocks.map((b) => b.kind === "bullet" && b.text)).toEqual([
      "Built React front ends.",
      "Wrote unit tests with Jest.",
    ]);
    expect(resume.sections[2].blocks).toEqual([
      { kind: "skills", label: "Languages", items: ["TypeScript", "Python", "Go"] },
    ]);
  });

  it("says so when role headings can't be found, and keeps the bullets", () => {
    const version: Section[] = [
      { id: "experience", heading: "Experience", lines: ["- Did a thing.", "- Did another."] },
    ];
    const { resume, notes } = modelFromSections(version, model);
    expect(resume.sections[0].blocks).toHaveLength(2);
    expect(notes).toEqual([expect.stringMatching(/couldn't find the role headings/)]);
  });

  it("works on a plain-text original too", () => {
    const plain = modelFromPlain(SAMPLE_RESUME);
    const back = modelFromSections(sectionsFromModel(plain), plain);
    expect(back.resume.sections.find((s) => s.heading === "EXPERIENCE")?.entries).toHaveLength(2);
    expect(back.resume.header.name).toBe("Jordan Avery");
  });

  it("compares lines loosely", () => {
    expect(looseKey("Acme — Engineer")).toBe(looseKey("Acme | Engineer"));
    expect(looseKey("Engineer at Acme")).toBe("engineer acme");
  });
});
