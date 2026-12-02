import { describe, expect, it } from "vitest";
import { contactLine, modelToText, pdfFileName, sectionRole } from "./model";
import { SAMPLE_RESUME, SAMPLE_TEMPLATE } from "./sample";
import {
  BLANK_TEMPLATE,
  isTemplate,
  parseTemplate,
  serializeTemplate,
  splitItems,
  stripLines,
} from "./template";

describe("template detection", () => {
  it("knows template markdown from plain text", () => {
    expect(isTemplate(SAMPLE_TEMPLATE)).toBe(true);
    expect(isTemplate(BLANK_TEMPLATE)).toBe(true);
    expect(isTemplate(SAMPLE_RESUME)).toBe(false);
    expect(isTemplate("## Summary\nText\n\n## Skills\n- Go")).toBe(true);
    expect(isTemplate("---\nnot front matter\n---\nJust text")).toBe(false);
    expect(isTemplate("")).toBe(false);
  });
});

describe("parseTemplate", () => {
  const { resume, warnings } = parseTemplate(SAMPLE_TEMPLATE);

  it("reads the header block", () => {
    expect(warnings).toEqual([]);
    expect(resume.header).toEqual({
      name: "Jordan Avery",
      headline: "Software Engineer | Web Platforms & APIs",
      location: "Portland, OR",
      email: "jordan.avery@example.com",
      phone: "(555) 010-0142",
      links: ["example.com/jordan-avery"],
      extra: [],
    });
    expect(contactLine(resume.header)).toBe(
      "Portland, OR | jordan.avery@example.com | (555) 010-0142 | example.com/jordan-avery",
    );
  });

  it("reads sections, entries, dates, groups, bullets, skills and paragraphs", () => {
    expect(resume.sections.map((s) => s.heading)).toEqual([
      "Summary",
      "Technical Skills",
      "Professional Experience",
      "Projects",
      "Education",
      "Licenses & Certifications",
    ]);
    expect(resume.sections[0].blocks).toEqual([
      { kind: "paragraph", text: expect.stringMatching(/^Software engineer with 6 years/) },
    ]);
    expect(resume.sections[1].blocks[0]).toEqual({
      kind: "skills",
      label: "Languages",
      items: ["JavaScript", "TypeScript", "Python", "SQL"],
    });
    const [northwind, bluefin] = resume.sections[2].entries;
    expect(northwind.heading).toBe("Northwind Labs | Software Engineer");
    expect(northwind.dates).toBe("Mar 2021 – Present");
    expect(northwind.groups.map((g) => [g.name, g.blocks.length])).toEqual([
      ["Platform & APIs", 2],
      ["Team", 1],
    ]);
    expect(bluefin.groups).toEqual([]);
    expect(bluefin.blocks).toHaveLength(2);
    expect(resume.sections[3].entries[0].heading).toBe("Trailhead");
    expect(resume.sections[3].entries[0].dates).toBeUndefined();
    expect(resume.sections[4].entries[0].dates).toBe("2018");
    expect(resume.sections[5].blocks).toEqual([{ kind: "bullet", text: "Example Cloud Practitioner" }]);
  });

  it("records the source line of each entry and group", () => {
    const lines = SAMPLE_TEMPLATE.split("\n");
    const northwind = resume.sections[2].entries[0];
    expect(lines[northwind.line!]).toBe("### Northwind Labs | Software Engineer");
    expect(lines[northwind.groups[1].line!]).toBe("#### Team");
  });

  it("drops comments and reads the blank template without warnings", () => {
    const blank = parseTemplate(BLANK_TEMPLATE);
    expect(blank.warnings).toEqual([]);
    expect(blank.resume.header.name).toBe("Your Name");
    expect(blank.resume.header.links).toHaveLength(2);
    expect(JSON.stringify(blank.resume)).not.toContain("template rules");
  });
});

describe("round trip", () => {
  it("serializes the sample back to the same text", () => {
    expect(serializeTemplate(parseTemplate(SAMPLE_TEMPLATE).resume)).toBe(SAMPLE_TEMPLATE);
  });

  it("is stable: parse(serialize(model)) gives the model back", () => {
    for (const text of [SAMPLE_TEMPLATE, BLANK_TEMPLATE]) {
      const first = parseTemplate(text).resume;
      const again = parseTemplate(serializeTemplate(first)).resume;
      expect(stripLines(again)).toEqual(stripLines(first));
    }
  });

  it("keeps unknown header fields, phone-less headers and items with commas in brackets", () => {
    const text = `---
name: Sam Lee
email: sam@example.com
links:
  - example.com/sam
pronouns: they/them
---

## Skills

- **Data:** SQL, Large Language Models (LLMs, RAG), dbt
`;
    const parsed = parseTemplate(text);
    expect(parsed.resume.sections[0].blocks[0]).toEqual({
      kind: "skills",
      label: "Data",
      items: ["SQL", "Large Language Models (LLMs, RAG)", "dbt"],
    });
    expect(parsed.warnings.map((w) => w.line)).toEqual([6]);
    expect(serializeTemplate(parsed.resume)).toBe(text);
  });
});

describe("messy input", () => {
  it("tolerates other bullet markers, wrapped lines and a missing header block, and says so", () => {
    const text = [
      "# Sam Lee", // 1
      "Data Engineer", // 2
      "sam@example.com | (555) 010-0199 | example.com/sam", // 3
      "", // 4
      "## Experience", // 5
      "### Acme | Engineer", // 6
      "2019 - 2022", // 7
      "* Built pipelines", // 8
      "  that ran nightly.", // 9
      "• Cut costs by 10%.", // 10
      "", // 11
      "| a | b |", // 12
      "_Stray italic line_", // 13
      "#### Orphan group?", // 14
      "", // 15
      "## Projects", // 16
      "#### Lonely group", // 17
      "Some text", // 18
      "more text on the same paragraph", // 19
      "---", // 20
    ].join("\n");
    const { resume, warnings } = parseTemplate(text);
    expect(resume.header).toMatchObject({
      name: "Sam Lee",
      headline: "Data Engineer",
      email: "sam@example.com",
      phone: "(555) 010-0199",
      links: ["example.com/sam"],
    });
    const acme = resume.sections[0].entries[0];
    expect(acme.dates).toBe("2019 - 2022");
    expect(acme.blocks.slice(0, 2)).toEqual([
      { kind: "bullet", text: "Built pipelines that ran nightly." },
      { kind: "bullet", text: "Cut costs by 10%." },
    ]);
    expect(acme.groups[0].name).toBe("Orphan group?");
    const projects = resume.sections[1];
    expect(projects.entries[0].heading).toBe("Lonely group");
    expect(projects.entries[0].blocks).toEqual([
      { kind: "paragraph", text: "Some text more text on the same paragraph" },
    ]);
    expect(warnings.map((w) => w.line)).toEqual([7, 12, 13, 17, 20]);
    expect(warnings.find((w) => w.line === 12)?.message).toMatch(/Tables/);
    expect(warnings.find((w) => w.line === 17)?.message).toMatch(/outside an entry/);
  });

  it("warns about a header block that never closes and a missing name", () => {
    const { warnings } = parseTemplate("---\nheadline: X\n\n## Summary\nHi");
    expect(warnings.map((w) => w.message)).toEqual([
      expect.stringMatching(/never closed/),
      expect.stringMatching(/No name/),
    ]);
  });

  it("puts text before any section under an untitled section, with a warning for an early entry", () => {
    const { resume, warnings } = parseTemplate("---\nname: A\n---\n\n### Lost entry\n- a bullet\n");
    expect(resume.sections[0]).toMatchObject({ heading: "" });
    expect(resume.sections[0].entries[0].blocks).toEqual([{ kind: "bullet", text: "a bullet" }]);
    expect(warnings[0].message).toMatch(/before any ## section/);
  });
});

describe("helpers", () => {
  it("splits lists on top-level commas", () => {
    expect(splitItems("A, B (C, D), E; F")).toEqual(["A", "B (C, D)", "E", "F"]);
  });

  it("names section roles", () => {
    expect(sectionRole("AI Engineering Projects")).toBe("projects");
    expect(sectionRole("Licenses & Certifications")).toBe("certifications");
    expect(sectionRole("Technical Skills")).toBe("skills");
    expect(sectionRole("Professional Experience")).toBe("experience");
    expect(sectionRole("Volunteering")).toBe("other");
  });

  it("writes plain text with capital headings", () => {
    const text = modelToText(parseTemplate(SAMPLE_TEMPLATE).resume);
    expect(text.split("\n").slice(0, 6)).toEqual([
      "Jordan Avery",
      "Software Engineer | Web Platforms & APIs",
      "Portland, OR | jordan.avery@example.com | (555) 010-0142 | example.com/jordan-avery",
      "",
      "SUMMARY",
      expect.stringMatching(/^Software engineer/),
    ]);
    expect(text).toContain("Languages: JavaScript, TypeScript, Python, SQL");
    expect(text).toContain(
      "Northwind Labs | Software Engineer\nMar 2021 – Present\nPlatform & APIs\n- Built",
    );
  });

  it("names the PDF file", () => {
    expect(pdfFileName("Jordan Avery", "Harbor and Pine")).toBe("Jordan_Avery_Resume_Harbor_and_Pine.pdf");
    expect(pdfFileName("Jordan Avery", "Senior Platform Engineer (Remote)")).toBe(
      "Jordan_Avery_Resume_Senior_Platform_Engineer_Remote.pdf",
    );
    expect(pdfFileName("Jordan Avery")).toBe("Jordan_Avery_Resume.pdf");
    expect(pdfFileName("", "Acme")).toBe("Resume_Acme.pdf");
  });
});
