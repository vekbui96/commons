import { describe, expect, it } from "vitest";
import { modelFromPlain } from "../fromText";
import { SAMPLE_POSTING, SAMPLE_RESUME, SAMPLE_TEMPLATE } from "../sample";
import { tailor } from "../tailor";
import { parseTemplate, serializeTemplate, stripLines } from "../template";
import { buildNewJob } from "./payload";
import { layoutResume, pageText, type Measure } from "../layout";
import type { Resume } from "../model";
import {
  looseKey,
  modelFromSections,
  resumeEntries,
  rolesFromModel,
  sectionsFromModel,
  splitLong,
} from "./structure";
import type { LineKind, Section } from "./types";

const model = parseTemplate(SAMPLE_TEMPLATE).resume;

describe("model -> contract sections", () => {
  const sections = sectionsFromModel(model);

  it("sends the headline as the only header line, then structured sections in reading order", () => {
    expect(sections.map((s) => s.id)).toEqual([
      "header",
      "summary",
      "skills",
      "experience",
      "projects",
      "education",
      "certifications",
    ]);
    // Contact details go in resume.header, never in a draft section.
    expect(sections[0]).toEqual({
      id: "header",
      heading: "",
      lines: ["Software Engineer | Web Platforms & APIs"],
    });
    expect(JSON.stringify(sections)).not.toMatch(/example\.com|555|Portland/);
    expect(sections[1]!.intro).toEqual([expect.stringMatching(/^Software engineer with 6 years/)]);
    expect(sections[2]!.skills![0]).toEqual({
      label: "Languages",
      items: ["JavaScript", "TypeScript", "Python", "SQL"],
    });
    expect(sections[3]!.entries![0]).toEqual({
      ref: "northwind-labs",
      heading: "Northwind Labs | Software Engineer",
      dates: "Mar 2021 – Present",
      bullets: [],
      groups: [
        {
          name: "Platform & APIs",
          bullets: [
            "Built REST APIs in Node.js and PostgreSQL serving 2 million requests a day.",
            "Moved the team's services to Docker and set up CI/CD with GitHub Actions.",
          ],
        },
        { name: "Team", bullets: ["Mentored two junior engineers and led weekly code reviews."] },
      ],
    });
    expect(sections[6]!.intro).toEqual(["- Example Cloud Practitioner"]);
    expect(JSON.stringify(sections)).not.toMatch(/\*\*|^#/m);
  });

  it("derives lines the way the API does, so an older API reads the same text", () => {
    expect(sections[2]!.lines[0]).toBe("Languages: JavaScript, TypeScript, Python, SQL");
    expect(sections[3]!.lines.slice(0, 4)).toEqual([
      "Northwind Labs | Software Engineer",
      "Mar 2021 – Present",
      "Platform & APIs",
      "- Built REST APIs in Node.js and PostgreSQL serving 2 million requests a day.",
    ]);
  });

  it("keeps a long experience section whole (no 60-line split)", () => {
    const long = structuredClone(model);
    const exp = long.sections.find((s) => s.heading === "Professional Experience")!;
    exp.entries[1]!.blocks = Array.from({ length: 35 }, (_, i) => ({ kind: "bullet", text: `b${i}` }));
    exp.entries[0]!.groups[0]!.blocks = Array.from({ length: 35 }, (_, i) => ({
      kind: "bullet",
      text: `a${i}`,
    }));
    const out = sectionsFromModel(long);
    expect(out.filter((s) => s.id.startsWith("experience"))).toHaveLength(1);
    expect(out.find((s) => s.id === "experience")!.lines.length).toBeGreaterThan(60);
  });

  it("lists roles, projects and education with unique ids and group names", () => {
    const entries = resumeEntries(model);
    expect(entries.roles).toEqual([
      {
        id: "northwind-labs",
        employer: "Northwind Labs",
        title: "Software Engineer",
        dates: "Mar 2021 – Present",
        groups: ["Platform & APIs", "Team"],
      },
      {
        id: "bluefin-studio",
        employer: "Bluefin Studio",
        title: "Junior Developer",
        dates: "Jun 2018 – Feb 2021",
        groups: [],
      },
    ]);
    expect(entries.projects).toEqual([{ id: "trailhead", name: "Trailhead", groups: [] }]);
    expect(entries.education).toEqual([
      {
        id: "cascade-state-university",
        school: "Cascade State University",
        degree: "B.S. in Computer Science",
        dates: "2018",
        groups: [],
      },
    ]);
    expect(rolesFromModel(model)).toEqual(entries.roles);
    const ids = [...entries.ids.values()];
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^[A-Za-z0-9_-]{1,40}$/.test(id))).toBe(true);
  });

  it("gives two entries with the same name different ids", () => {
    const twice = structuredClone(model);
    const exp = twice.sections.find((s) => s.heading === "Professional Experience")!;
    exp.entries.push({ ...structuredClone(exp.entries[0]!), heading: "Northwind Labs | Intern" });
    expect(resumeEntries(twice).roles.map((r) => r.id)).toEqual([
      "northwind-labs",
      "bluefin-studio",
      "northwind-labs-2",
    ]);
  });

  it("is what a template job sends: entries, skills and header from the resume, structured draft", () => {
    const result = tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING);
    const job = buildNewJob({ resume: SAMPLE_TEMPLATE, posting: SAMPLE_POSTING, result });
    expect(job.resume.roles[0]).toMatchObject({ id: "northwind-labs", employer: "Northwind Labs" });
    expect(job.resume.projects).toEqual([{ id: "trailhead", name: "Trailhead", groups: [] }]);
    expect(job.resume.education![0]!.id).toBe("cascade-state-university");
    expect(job.resume.skills!.map((s) => s.label)).toEqual([
      "Languages",
      "Frameworks & Libraries",
      "Cloud & DevOps",
      "Testing",
    ]);
    expect(job.resume.header).toEqual({
      name: "Jordan Avery",
      headline: "Software Engineer | Web Platforms & APIs",
      location: "Portland, OR",
      email: "jordan.avery@example.com",
      phone: "(555) 010-0142",
      links: ["example.com/jordan-avery"],
    });
    // Every entry ref names a resume id.
    const ids = new Set(
      [...job.resume.roles, ...job.resume.projects!, ...job.resume.education!].map((e) => e.id),
    );
    const refs = job.draft.sections.flatMap((s) => s.entries ?? []).map((e) => e.ref);
    expect(refs.length).toBeGreaterThan(0);
    expect(refs.every((r) => ids.has(r))).toBe(true);
    expect(job.draft.sections.flatMap((s) => s.lines).join("\n")).not.toMatch(/jordan\.avery@/);
  });
});

/** What the API sends back for a structured section: derived lines and kinds added. */
function asApiReturns(s: Section): Section {
  if (!s.entries && !s.intro && !s.skills) return s;
  const kinds: LineKind[] = [];
  for (const t of s.intro ?? []) kinds.push(/^- /.test(t) ? "bullet" : "paragraph");
  for (const _ of s.skills ?? []) kinds.push("skills");
  for (const e of s.entries ?? []) {
    if (e.heading) kinds.push("entry");
    if (e.dates) kinds.push("dates");
    for (const _ of e.bullets) kinds.push("bullet");
    for (const g of e.groups) kinds.push("group", ...g.bullets.map((): LineKind => "bullet"));
  }
  return { ...s, kinds };
}

const measure: Measure = (text, _style, size) => text.length * size * 0.5;
const pdfLines = (r: Resume) => layoutResume(r, { measure }).pages.flatMap(pageText);

describe("structured AI version -> model", () => {
  it("round trips: model, payload, structured version, model, PDF text in the same order", () => {
    const result = tailor(SAMPLE_TEMPLATE, SAMPLE_POSTING);
    const job = buildNewJob({ resume: SAMPLE_TEMPLATE, posting: SAMPLE_POSTING, result });
    const draft = parseTemplate(result.draft.text).resume;
    const back = modelFromSections(job.draft.sections.map(asApiReturns), model);
    expect(back.notes).toEqual([]);
    expect(stripLines(back.resume)).toEqual(stripLines({ ...draft, header: model.header }));
    expect(pdfLines(back.resume)).toEqual(pdfLines({ ...draft, header: model.header }));
  });

  it("gives the original template back when nothing changes", () => {
    const back = modelFromSections(sectionsFromModel(model).map(asApiReturns), model);
    expect(serializeTemplate(back.resume)).toBe(SAMPLE_TEMPLATE);
  });

  it("maps rewritten entries by ref, keeping the original heading, dates and group names", () => {
    const version: Section[] = [
      { id: "header", heading: "", lines: ["Senior Platform Engineer"] },
      asApiReturns({
        id: "experience",
        heading: "Professional Experience",
        lines: [],
        intro: [],
        skills: [],
        entries: [
          // Reordered, heading reworded and dates changed: the ref decides.
          {
            ref: "bluefin-studio",
            heading: "Bluefin Studio — Developer",
            dates: "2018 to 2021",
            bullets: ["Shipped React front ends in TypeScript."],
            groups: [],
          },
          {
            ref: "northwind-labs",
            heading: "Northwind Labs | Software Engineer",
            dates: "Mar 2021 – Present",
            bullets: [],
            groups: [{ name: "platform & apis", bullets: ["- Ran Kubernetes clusters."] }],
          },
          { ref: "", heading: "Made Up Corp | CTO", dates: "2030", bullets: ["Did it all."], groups: [] },
        ],
      }),
      asApiReturns({
        id: "skills",
        heading: "Technical Skills",
        lines: [],
        skills: [{ label: "Languages", items: ["TypeScript", "Go"] }],
      }),
    ];
    const { resume, notes } = modelFromSections(version, model);
    expect(notes).toEqual([]);
    expect(resume.header.headline).toBe("Senior Platform Engineer");
    expect(resume.header.email).toBe("jordan.avery@example.com");
    const [bluefin, northwind, unknown] = resume.sections[0]!.entries;
    expect(bluefin).toEqual({
      heading: "Bluefin Studio | Junior Developer",
      dates: "Jun 2018 – Feb 2021",
      blocks: [{ kind: "bullet", text: "Shipped React front ends in TypeScript." }],
      groups: [],
    });
    expect(northwind!.groups).toEqual([
      { name: "Platform & APIs", blocks: [{ kind: "bullet", text: "Ran Kubernetes clusters." }] },
    ]);
    expect(unknown).toMatchObject({ heading: "Made Up Corp | CTO", dates: "2030" });
    expect(resume.sections[1]!.blocks).toEqual([
      { kind: "skills", label: "Languages", items: ["TypeScript", "Go"] },
    ]);
  });

  it("splits a summary over 600 characters between sentences and joins it again", () => {
    const long = structuredClone(model);
    const sentence = "Built and ran web platforms for product teams across many years of work.";
    const text = Array.from({ length: 12 }, () => sentence).join(" ");
    long.sections[0]!.blocks = [{ kind: "paragraph", text }];
    const out = sectionsFromModel(long);
    const intro = out.find((s) => s.id === "summary")!.intro!;
    expect(intro.length).toBeGreaterThan(1);
    expect(intro.every((l) => l.length <= 600 && l.endsWith("."))).toBe(true);
    expect(intro.join(" ")).toBe(text);
    const back = modelFromSections(out.map(asApiReturns), long);
    expect(back.resume.sections[0]!.blocks).toEqual([{ kind: "paragraph", text }]);
    expect(splitLong("short", 600)).toEqual(["short"]);
  });

  it("handles a version with structured and plain sections side by side", () => {
    const version: Section[] = [
      { id: "summary", heading: "Summary", lines: ["Platform engineer."] },
      asApiReturns(sectionsFromModel(model).find((s) => s.id === "projects")!),
    ];
    const { resume } = modelFromSections(version, model);
    expect(resume.sections[0]!.blocks).toEqual([{ kind: "paragraph", text: "Platform engineer." }]);
    expect(resume.sections[1]!.entries[0]!.heading).toBe("Trailhead");
  });
});

/** A version as an older API returns it: lines only, no structure. */
const plain = (sections: Section[]): Section[] =>
  sections.map(({ id, heading, lines }) => ({ id, heading, lines }));

describe("plain (old) AI version -> model", () => {
  it("gives the same resume back when the version leaves the lines alone", () => {
    const back = modelFromSections(plain(sectionsFromModel(model)), model);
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
    const original = modelFromPlain(SAMPLE_RESUME);
    const plainSections = plain;
    const back = modelFromSections(plainSections(sectionsFromModel(original)), original);
    expect(back.resume.sections.find((s) => s.heading === "EXPERIENCE")?.entries).toHaveLength(2);
    expect(back.resume.header.name).toBe("Jordan Avery");
  });

  it("compares lines loosely", () => {
    expect(looseKey("Acme — Engineer")).toBe(looseKey("Acme | Engineer"));
    expect(looseKey("Engineer at Acme")).toBe("engineer acme");
  });
});
