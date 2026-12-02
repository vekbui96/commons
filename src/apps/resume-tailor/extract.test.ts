import { describe, expect, it } from "vitest";
import { analysePosting, extractTitle, extractYears, lineImportance } from "./extract";
import { SAMPLE_POSTING } from "./sample.fixture";

const posting = analysePosting(SAMPLE_POSTING);
const byId = (id: string) => [...posting.skills, ...posting.certifications].find((k) => k.id === id);

describe("analysePosting on the sample posting", () => {
  it("finds the title, seniority and years", () => {
    expect(posting.title).toBe("Senior Platform Engineer");
    expect(posting.seniority).toEqual({ level: "Senior", from: "title" });
    expect(posting.years).toEqual([
      {
        min: 5,
        max: undefined,
        importance: "required",
        text: "5+ years of experience in software or platform engineering",
      },
    ]);
  });

  it("finds education with its field", () => {
    expect(posting.education.map((e) => [e.label, e.importance])).toEqual([
      ["Bachelor's degree in Computer Science", "required"],
    ]);
  });

  it("marks skills required or preferred from the posting's headings", () => {
    expect(byId("kubernetes")?.importance).toBe("required");
    expect(byId("terraform")?.importance).toBe("required");
    expect(byId("go")?.importance).toBe("required");
    expect(byId("prometheus")?.importance).toBe("preferred");
    expect(byId("grafana")?.importance).toBe("preferred");
    expect(byId("mentoring")?.importance).toBe("preferred");
    expect(byId("aws-saa")).toMatchObject({ kind: "certification", importance: "preferred" });
  });

  it("puts required skills first, then by how often they are mentioned", () => {
    const order = posting.skills.map((k) => k.id);
    expect(order[0]).toBe("kubernetes");
    expect(order.indexOf("kubernetes")).toBeLessThan(order.indexOf("prometheus"));
    expect(byId("kubernetes")?.count).toBe(3);
  });

  it("keeps the posting's own wording", () => {
    expect(byId("iac")?.asWritten).toBe("infrastructure as code");
  });

  it("finds repeated phrases but not known skills or the title again", () => {
    const phrases = posting.phrases.map((k) => k.label);
    expect(phrases).toContain("developer platform");
    expect(phrases).not.toContain("infrastructure");
    expect(phrases).not.toContain("platform engineer");
    expect(phrases.every((p) => p.split(" ").length <= 3)).toBe(true);
    expect(posting.phrases.find((k) => k.label === "platform")?.asWritten).toBe("platform");
  });
});

describe("aliases", () => {
  it("matches common aliases, case-insensitively", () => {
    const found = analysePosting("We use k8s, JS, Postgres and golang daily.").skills.map((k) => k.id);
    expect(found).toEqual(expect.arrayContaining(["kubernetes", "javascript", "postgresql", "go"]));
  });

  it("does not confuse Java with JavaScript, or SQL with PostgreSQL", () => {
    const found = analysePosting("JavaScript and PostgreSQL experience").skills.map((k) => k.id);
    expect(found).not.toContain("java");
    expect(found).not.toContain("sql");
  });

  it("keeps the case of everyday words", () => {
    const found = analysePosting(
      "You will react to incidents and go the extra mile. You excel at writing.",
    ).skills.map((k) => k.id);
    expect(found).not.toContain("react");
    expect(found).not.toContain("go");
    expect(found).not.toContain("excel");
  });

  it("handles symbols in names", () => {
    const found = analysePosting("C#, C++, .NET and CI/CD with Node.js").skills.map((k) => k.id);
    expect(found).toEqual(expect.arrayContaining(["csharp", "cpp", "dotnet", "cicd", "nodejs"]));
    expect(found).not.toContain("javascript");
  });
});

describe("pieces", () => {
  it("reads inline cues over the section", () => {
    expect(lineImportance("Requirements\n- Python\n- Go is a plus\nAbout us\n- Rust")).toEqual([
      "required",
      "required",
      "preferred",
      "mentioned",
      "mentioned",
    ]);
  });

  it("finds a labelled title and a title in prose", () => {
    expect(extractTitle("Acme hiring\nJob title: Data Analyst II\nWe are...")).toBe("Data Analyst II");
    expect(
      extractTitle("We are a small studio.\nOur team is growing and we need a Product Designer to join."),
    ).toBe("Product Designer");
  });

  it("reads year ranges and number words, and ignores years without experience", () => {
    const years = extractYears(
      "3-5 years of professional experience\nFounded ten years ago\nAt least five years experience",
      ["mentioned", "mentioned", "required"],
    );
    expect(years.map((y) => [y.min, y.max, y.importance])).toEqual([
      [3, 5, "mentioned"],
      [5, undefined, "required"],
    ]);
  });

  it("returns an empty analysis for empty text", () => {
    expect(analysePosting("")).toMatchObject({
      title: null,
      skills: [],
      certifications: [],
      phrases: [],
      education: [],
      years: [],
    });
  });
});
