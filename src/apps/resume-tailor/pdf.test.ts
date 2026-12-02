// @vitest-environment node
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { resumePdf, resumePdfBlob } from "./pdf";
import { SAMPLE_TEMPLATE } from "./sample";
import { parseTemplate } from "./template";

interface Item {
  str: string;
  transform: number[];
}

/** Each page's text, as pdf.js extracts it, joined into lines top to bottom. */
async function extract(bytes: Uint8Array): Promise<string[][]> {
  const doc = await getDocument({ data: bytes.slice(), useSystemFonts: false, verbosity: 0 }).promise;
  const pages: string[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const lines: { y: number; parts: { x: number; s: string }[] }[] = [];
    for (const item of content.items as Item[]) {
      if (!("str" in item) || !item.str) continue;
      const [, , , , x, y] = item.transform;
      const line = lines.find((l) => Math.abs(l.y - y) < 0.5);
      if (line) line.parts.push({ x, s: item.str });
      else lines.push({ y, parts: [{ x, s: item.str }] });
    }
    // Content-stream order must already be top to bottom (reading order), footer last.
    const ys = lines.map((l) => l.y);
    const body = ys.slice(0, -1);
    expect(body).toEqual([...body].sort((a, b) => b - a));
    pages.push(
      lines.map((l) =>
        l.parts
          .map((p) => p.s)
          .join("")
          .trim(),
      ),
    );
  }
  await doc.destroy();
  return pages;
}

const resume = parseTemplate(SAMPLE_TEMPLATE).resume;

describe("resume PDF", () => {
  it("is a valid PDF file", async () => {
    const bytes = await resumePdf(resume);
    const head = new TextDecoder().decode(bytes.slice(0, 8));
    expect(head).toMatch(/^%PDF-1\.\d/);
    expect(new TextDecoder().decode(bytes.slice(-8))).toContain("%%EOF");
    const doc = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
    expect(doc.numPages).toBe(1);
    const page = await doc.getPage(1);
    expect(page.view).toEqual([0, 0, 612, 792]);
    const meta = await doc.getMetadata();
    expect(meta.info).toMatchObject({ Title: "Jordan Avery Resume", Author: "Jordan Avery" });
    await doc.destroy();
  });

  it("holds real, extractable text in reading order", async () => {
    const [lines] = await extract(await resumePdf(resume));
    const expected = [
      "JORDAN AVERY",
      "Portland, OR | jordan.avery@example.com | (555) 010-0142 | example.com/jordan-avery",
      "SOFTWARE ENGINEER | WEB PLATFORMS & APIS",
      "SUMMARY",
      "TECHNICAL SKILLS",
      "Languages: JavaScript, TypeScript, Python, SQL",
      "PROFESSIONAL EXPERIENCE",
      "NORTHWIND LABS - Software Engineer",
      "Mar 2021 – Present",
      "Platform & APIs",
      "- Built REST APIs in Node.js and PostgreSQL serving 2 million requests a day.",
      "BLUEFIN STUDIO - Junior Developer",
      "PROJECTS",
      "Trailhead",
      "EDUCATION",
      "CASCADE STATE UNIVERSITY - B.S. in Computer Science",
      "LICENSES & CERTIFICATIONS",
      "Example Cloud Practitioner",
    ];
    let at = -1;
    for (const line of expected) {
      const i = lines.indexOf(line, at + 1);
      expect(i, `"${line}" after line ${at}`).toBeGreaterThan(at);
      at = i;
    }
    // The footer: name | headline on the left, the page number on the right.
    expect(lines.at(-1)).toMatch(/^Jordan Avery \| Software Engineer - Web Platforms & APIs.*Page 1$/);
  });

  it("spreads a long resume over pages with a running header and continued section", async () => {
    const long = parseTemplate(SAMPLE_TEMPLATE).resume;
    for (let i = 1; i <= 8; i++)
      long.sections[2].entries.push({
        heading: `Company ${i} | Engineer`,
        dates: "2010 – 2012",
        blocks: Array.from({ length: 4 }, (_, j) => ({
          kind: "bullet" as const,
          text: `Delivered project ${i}.${j + 1} with a measurable result for the team and its users.`,
        })),
        groups: [],
      });
    const pages = await extract(await resumePdf(long));
    expect(pages.length).toBeGreaterThanOrEqual(2);
    expect(pages[1][0]).toBe("JORDAN AVERY | WEB PLATFORMS & APIS");
    expect(pages[1][1]).toBe("PROFESSIONAL EXPERIENCE - CONTINUED");
    expect(pages[1].at(-1)).toMatch(/Page 2$/);
  });

  it("draws characters the standard font lacks as look-alikes instead of failing", async () => {
    const odd = parseTemplate(SAMPLE_TEMPLATE).resume;
    odd.sections[0].blocks = [{ kind: "paragraph", text: "Cut costs → 30% with Zoë‑and team ✓ 你好" }];
    const [lines] = await extract(await resumePdf(odd));
    expect(lines).toContain("Cut costs -> 30% with Zoë-and team");
  });

  it("makes a Blob for download", async () => {
    const blob = await resumePdfBlob(resume);
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(1000);
  });
});
