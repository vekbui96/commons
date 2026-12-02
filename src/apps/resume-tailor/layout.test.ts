import { describe, expect, it } from "vitest";
import {
  layoutResume,
  PAGE,
  pageText,
  plainInline,
  shortHeadline,
  SIZES,
  wrap,
  type LaidOutPage,
  type Measure,
  type TextOp,
} from "./layout";
import type { Resume, ResumeEntry } from "./model";
import { SAMPLE_TEMPLATE } from "./sample";
import { parseTemplate } from "./template";

/** A fixed-width stand-in for font metrics: half the size per character. */
const measure: Measure = (text, _style, size) => text.length * size * 0.5;
const sample = () => parseTemplate(SAMPLE_TEMPLATE).resume;

const texts = (page: LaidOutPage) => page.ops.filter((o): o is TextOp => o.type === "text");
const body = (page: LaidOutPage) => texts(page).filter((t) => t.y > PAGE.footerY + 1);

function bullets(n: number, words = 30): ResumeEntry["blocks"] {
  return Array.from({ length: n }, (_, i) => ({
    kind: "bullet" as const,
    text: `Bullet ${i + 1} ${"word ".repeat(words).trim()}.`,
  }));
}

/** The sample with extra roles, long enough for three pages. */
function longResume(): Resume {
  const r = sample();
  const exp = r.sections[2];
  for (let i = 0; i < 6; i++)
    exp.entries.push({
      heading: `Company ${i + 1} | Engineer`,
      dates: "2010 – 2012",
      blocks: bullets(4),
      groups: [],
    });
  return r;
}

describe("helpers", () => {
  it("wraps words to the width, splitting a word that can't fit", () => {
    expect(wrap("aa bb cc dd", 25, 25, "regular", 10, measure)).toEqual(["aa bb", "cc dd"]);
    expect(wrap("aa bb cc", 10, 25, "regular", 10, measure)).toEqual(["aa", "bb cc"]);
    expect(wrap("abcdefghij", 25, 25, "regular", 10, measure)).toEqual(["abcde", "fghij"]);
    expect(wrap("", 25, 25, "regular", 10, measure)).toEqual([""]);
  });

  it("drops inline markdown and shortens the headline", () => {
    expect(plainInline("Led **API** work on _payments_ ([docs](x)) with `go`")).toBe(
      "Led API work on payments (docs) with go",
    );
    expect(shortHeadline("Software Engineer | Web Platforms & APIs")).toBe("Web Platforms & APIs");
    expect(shortHeadline("Software Engineer")).toBe("Software Engineer");
  });
});

describe("page 1", () => {
  const { pages } = layoutResume(sample(), { measure });
  const lines = pageText(pages[0]);

  it("fits the sample on one page", () => {
    expect(pages).toHaveLength(1);
  });

  it("starts with the name, contact line, headline and a rule", () => {
    expect(lines.slice(0, 4)).toEqual([
      "JORDAN AVERY",
      "Portland, OR | jordan.avery@example.com | (555) 010-0142 | example.com/jordan-avery",
      "SOFTWARE ENGINEER | WEB PLATFORMS & APIS",
      "SUMMARY",
    ]);
    const name = texts(pages[0])[0];
    expect(name).toMatchObject({ size: SIZES.name, style: "bold", color: "navy", y: PAGE.top });
    const rule = pages[0].ops.find((o) => o.type === "rule");
    expect(rule).toMatchObject({ x1: PAGE.margin, x2: PAGE.width - PAGE.margin });
  });

  it("writes entries as COMPANY - Title with italic dates, groups and '-' bullets in order", () => {
    const i = lines.indexOf("NORTHWIND LABS - Software Engineer");
    expect(lines.slice(i, i + 4)).toEqual([
      "NORTHWIND LABS - Software Engineer",
      "Mar 2021 – Present",
      "Platform & APIs",
      "- Built REST APIs in Node.js and PostgreSQL serving 2 million requests a day.",
    ]);
    expect(texts(pages[0]).find((t) => t.text === "Mar 2021 – Present")).toMatchObject({
      style: "italic",
      color: "muted",
    });
    // A project without a title or dates is a small subhead, not an entry title.
    expect(texts(pages[0]).find((t) => t.text === "Trailhead")).toMatchObject({
      size: SIZES.group,
      color: "navy",
    });
  });

  it("writes skills as a bold label then the list, and certifications inline", () => {
    const label = texts(pages[0]).find((t) => t.text === "Languages: ");
    expect(label).toMatchObject({ style: "bold" });
    expect(lines).toContain("Languages: JavaScript, TypeScript, Python, SQL");
    expect(lines).toContain("Example Cloud Practitioner");
  });

  it("has the footer: name | headline (with '-'), and the page number", () => {
    const footer = texts(pages[0]).filter((t) => t.y === PAGE.footerY);
    expect(footer.map((t) => t.text)).toEqual([
      "Jordan Avery | Software Engineer - Web Platforms & APIs",
      "Page 1",
    ]);
  });

  it("keeps text inside the margins", () => {
    for (const t of body(pages[0])) {
      expect(t.x).toBeGreaterThanOrEqual(PAGE.margin);
      expect(t.x + measure(t.text, t.style, t.size)).toBeLessThanOrEqual(PAGE.width - PAGE.margin + 0.01);
    }
  });
});

describe("pagination", () => {
  const resume = longResume();
  const { pages } = layoutResume(resume, { measure });

  it("spills onto more pages, never below the bottom margin", () => {
    expect(pages.length).toBeGreaterThanOrEqual(2);
    for (const page of pages) for (const t of body(page)) expect(t.y).toBeGreaterThanOrEqual(PAGE.bottom);
  });

  it("numbers every page in the footer", () => {
    pages.forEach((page, i) => expect(pageText(page).at(-1)).toMatch(new RegExp(`Page ${i + 1}$`)));
  });

  it("starts page 2+ with the running header and a rule", () => {
    for (const page of pages.slice(1)) {
      const first = body(page)[0];
      expect(first).toMatchObject({
        text: "JORDAN AVERY | WEB PLATFORMS & APIS",
        y: PAGE.runningY,
        size: SIZES.running,
      });
      expect(page.ops.find((o) => o.type === "rule")).toMatchObject({ y: PAGE.runningRuleY });
    }
  });

  it("marks a section that carries on as CONTINUED", () => {
    expect(pageText(pages[1])[1]).toBe("PROFESSIONAL EXPERIENCE - CONTINUED");
  });

  it("never leaves a heading, entry title, dates or group at the bottom of a page", () => {
    for (const page of pages.slice(0, -1)) {
      const lowest = body(page).sort((a, b) => a.y - b.y)[0];
      expect(lowest.color === "navy" || lowest.style === "italic" || lowest.size === SIZES.entry).toBe(false);
    }
  });

  it("keeps an entry title with its dates and first two bullets", () => {
    for (const page of pages) {
      const lines = pageText(page);
      lines.forEach((line, i) => {
        if (!/^COMPANY \d - Engineer$/.test(line)) return;
        const after = lines.slice(i + 1, i + 8);
        expect(after[0]).toBe("2010 – 2012");
        expect(after.filter((l) => l.startsWith("- Bullet")).length).toBeGreaterThanOrEqual(2);
      });
    }
  });

  it("never splits one bullet across pages", () => {
    for (const page of pages.slice(1)) {
      const firstBody = pageText(page)[2];
      // The first line after the headers is a heading, a title or a bullet's first line.
      expect(firstBody.startsWith("word")).toBe(false);
    }
  });

  it("does not mark a section CONTINUED when it starts at the top of a page", () => {
    // Grow a filler section until the next section is pushed to the top of page 2.
    const tops = new Set<string>();
    for (let n = 30; n < 70; n++) {
      const r = sample();
      r.sections.splice(1, 0, { heading: "Filler", blocks: bullets(n, 1), entries: [] });
      tops.add(pageText(layoutResume(r, { measure }).pages[1])[1]);
    }
    expect(tops).toContain("FILLER - CONTINUED");
    expect(tops).toContain("TECHNICAL SKILLS");
  });

  it("reads top to bottom: the text order on each page follows the resume", () => {
    const all = pages.flatMap(pageText).filter((l) => /^(- Bullet \d|COMPANY \d)/.test(l));
    const companies = all.filter((l) => l.startsWith("COMPANY")).map((l) => Number(l.split(" ")[1]));
    expect(companies).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
