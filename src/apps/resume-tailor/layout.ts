/**
 * The PDF layout engine: a `Resume` in, positioned text and rules out, page by
 * page. Pure and font-agnostic (the caller passes a `measure` function), so the
 * wrapping, pagination and keep-with-next rules are unit-tested without a PDF.
 *
 * The look follows a classic one-column resume on US Letter: a large navy name,
 * a muted contact line, a bold capital headline and a thin rule; navy capital
 * section headings; bold entry titles with grey italic dates; small navy group
 * subheads; "-" bullets with a hanging indent; bold skill labels. Every page has
 * a footer ("Name | Headline", "Page N"); page 2+ starts with a running header,
 * and a section that spills over says "<SECTION> - CONTINUED". Coordinates are
 * PDF points with y measured up from the bottom of the page.
 */
import {
  contactLine,
  entryParts,
  sectionRole,
  type Block,
  type Resume,
  type ResumeEntry,
  type ResumeSection,
} from "./model";

export type FontStyle = "regular" | "bold" | "italic";
export type ColorName = "navy" | "text" | "muted" | "rule";
export type Measure = (text: string, style: FontStyle, size: number) => number;

export interface TextOp {
  type: "text";
  x: number;
  y: number;
  text: string;
  style: FontStyle;
  size: number;
  color: ColorName;
}

export interface RuleOp {
  type: "rule";
  x1: number;
  x2: number;
  y: number;
  width: number;
  color: ColorName;
}

export type Op = TextOp | RuleOp;

export interface LaidOutPage {
  ops: Op[];
}

/** RGB, 0-1. */
export const COLORS: Record<ColorName, [number, number, number]> = {
  navy: [23 / 255, 50 / 255, 77 / 255],
  text: [17 / 255, 17 / 255, 17 / 255],
  muted: [82 / 255, 97 / 255, 107 / 255],
  rule: [201 / 255, 210 / 255, 218 / 255],
};

export const PAGE = {
  width: 612,
  height: 792,
  margin: 49.2,
  /** Lowest baseline for body text. */
  bottom: 50,
  /** First baseline on page 1 (the name). */
  top: 734,
  footerY: 18,
  footerMargin: 43.2,
  runningY: 746,
  runningRuleY: 741.5,
  /** First body baseline on page 2+. */
  continuedTop: 723,
};

export const SIZES = {
  name: 21,
  contact: 9.2,
  headline: 10.8,
  heading: 10.8,
  entry: 10.1,
  dates: 8.7,
  group: 9,
  paragraph: 9,
  bullet: 8.6,
  skills: 8.6,
  inline: 9,
  running: 9,
  footer: 7.4,
};

const BULLET_X = PAGE.margin + 4;
const BULLET_TEXT_X = PAGE.margin + 12;
const RIGHT = PAGE.width - PAGE.margin;

/** Row kinds; the gap before a row depends on what came before it. */
type Kind =
  | "H" // section heading
  | "E" // entry title
  | "EC" // entry title, wrapped
  | "D" // dates
  | "G" // group subhead (or a project name)
  | "P" // paragraph, first line
  | "PC" // paragraph, later line
  | "B" // bullet, first line
  | "BC" // bullet, later line
  | "S" // skills line, first line
  | "SC" // skills line, later line
  | "I" // inline list (certifications), first line
  | "IC"; // inline list, later line

interface Piece {
  x: number;
  text: string;
  style: FontStyle;
  size: number;
  color: ColorName;
}

interface Row {
  kind: Kind;
  pieces: Piece[];
  /** This row and the next must share a page. */
  keepNext: boolean;
  /** Index of the section the row belongs to. */
  section: number;
}

const AFTER_BODY = 21;
const GAPS: Partial<Record<Kind, Partial<Record<Kind | "*", number>>>> = {
  H: { P: 13.7, S: 13.2, E: 15.6, G: 14.3, B: 13.5, I: 13.7, "*": 14 },
  E: { EC: 12, D: 11.2, G: 13.7, B: 13, P: 13, S: 13, "*": 13 },
  EC: { EC: 12, D: 11.2, G: 13.7, B: 13, P: 13, "*": 13 },
  D: { G: 13.7, B: 12.8, P: 12.8, S: 12.8, E: 16, "*": 13 },
  G: { B: 12.2, P: 12.2, S: 12.2, G: 13, E: 16, "*": 12.2 },
  P: { PC: 11.75, P: 15, B: 13.3, S: 13.3, E: 16, G: 14.8, "*": 13.3 },
  B: { BC: 11.2, B: 13.3, G: 14.8, E: 16, P: 13.3, "*": 13.3 },
  S: { SC: 11.2, S: 13.2, "*": 13.2 },
  I: { IC: 11.75, "*": 13.3 },
};
GAPS.PC = GAPS.P;
GAPS.BC = GAPS.B;
GAPS.SC = GAPS.S;
GAPS.IC = GAPS.I;

/** Distance between the baseline of a `prev` row and the next row's baseline. */
export function gapBetween(prev: Kind, next: Kind): number {
  if (next === "H") return AFTER_BODY;
  const table = GAPS[prev] ?? {};
  return table[next] ?? table["*"] ?? 13;
}

/** Inline markdown off: **bold**, _italic_, `code`, [text](link). */
export function plainInline(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*(.+?)\*\*|__(.+?)__/g, "$1$2")
    .replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export interface LayoutOptions {
  measure: Measure;
  /** Makes text drawable by the PDF font (e.g. replaces characters it can't encode). */
  normalize?: (text: string) => string;
}

/** Words into lines no wider than `first` (then `rest`). A word too long for a line is split. */
export function wrap(
  text: string,
  first: number,
  rest: number,
  style: FontStyle,
  size: number,
  measure: Measure,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  const width = () => (lines.length === 0 ? first : rest);
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate, style, size) <= width()) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    // A single word wider than the line: split it by characters.
    while (measure(line, style, size) > width() && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && measure(line.slice(0, cut), style, size) > width()) cut--;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  if (line || lines.length === 0) lines.push(line);
  return lines;
}

/** The headline's short form for the running header: the part after its last "|". */
export function shortHeadline(headline: string): string {
  const parts = headline.split("|").map((s) => s.trim());
  return parts.at(-1) || headline.trim();
}

/* -------------------------------------------------------------------- rows */

class RowBuilder {
  rows: Row[] = [];
  constructor(
    private measure: Measure,
    private norm: (text: string) => string,
  ) {}

  private text(s: string): string {
    return this.norm(plainInline(s));
  }

  private push(kind: Kind, pieces: Piece[], section: number, keepNext = false) {
    this.rows.push({ kind, pieces, keepNext, section });
  }

  heading(text: string, section: number) {
    const t = this.text(text).toUpperCase();
    const lines = wrap(t, RIGHT - PAGE.margin, RIGHT - PAGE.margin, "bold", SIZES.heading, this.measure);
    for (const line of lines)
      this.push("H", [piece(PAGE.margin, line, "bold", SIZES.heading, "navy")], section, true);
  }

  entry(entry: ResumeEntry, section: number) {
    const { primary, secondary } = entryParts(entry.heading);
    const subhead = !secondary && !entry.dates;
    if (subhead) {
      this.group(entry.heading, section);
    } else if (entry.heading.trim()) {
      const title = secondary
        ? `${this.text(primary).toUpperCase()} - ${this.text(secondary)}`
        : this.text(primary);
      const width = RIGHT - PAGE.margin;
      wrap(title, width, width, "bold", SIZES.entry, this.measure).forEach((line, i) =>
        this.push(
          i === 0 ? "E" : "EC",
          [piece(PAGE.margin, line, "bold", SIZES.entry, "text")],
          section,
          true,
        ),
      );
    }
    if (entry.dates)
      this.push(
        "D",
        [piece(PAGE.margin, this.text(entry.dates), "italic", SIZES.dates, "muted")],
        section,
        true,
      );
    this.blocks(entry.blocks, section, false);
    for (const g of entry.groups) {
      this.group(g.name, section);
      this.blocks(g.blocks, section, false);
    }
  }

  group(name: string, section: number) {
    const width = RIGHT - PAGE.margin;
    for (const line of wrap(this.text(name), width, width, "bold", SIZES.group, this.measure))
      this.push("G", [piece(PAGE.margin, line, "bold", SIZES.group, "navy")], section, true);
  }

  /** Blocks of one container. The first bullet keeps with the second (no lone bullet under a heading). */
  blocks(blocks: Block[], section: number, inline: boolean) {
    if (inline) {
      this.inline(
        blocks.map((b) => (b.kind === "bullet" || b.kind === "paragraph" ? b.text : b.label)),
        section,
      );
      return;
    }
    let bullets = 0;
    blocks.forEach((block, index) => {
      if (block.kind === "paragraph") this.paragraph(block.text, section);
      else if (block.kind === "skills") this.skills(block.label, block.items, section);
      else {
        this.bullet(block.text, section);
        bullets++;
        // Keep the first bullet with the second when they sit together under a heading.
        if (bullets === 1 && blocks[index + 1]?.kind === "bullet")
          this.rows[this.rows.length - 1].keepNext = true;
      }
      if (block.kind !== "bullet") bullets = 0;
    });
  }

  paragraph(text: string, section: number) {
    const width = RIGHT - PAGE.margin;
    const lines = wrap(this.text(text), width, width, "regular", SIZES.paragraph, this.measure);
    lines.forEach((line, i) => {
      // Short paragraphs stay whole; longer ones keep 2 lines at each end together.
      const keep = lines.length <= 3 ? i < lines.length - 1 : i === 0 || i === lines.length - 2;
      this.push(
        i === 0 ? "P" : "PC",
        [piece(PAGE.margin, line, "regular", SIZES.paragraph, "text")],
        section,
        keep,
      );
    });
  }

  bullet(text: string, section: number) {
    const size = SIZES.bullet;
    const firstWidth = RIGHT - BULLET_X;
    const restWidth = RIGHT - BULLET_TEXT_X;
    const lines = wrap(`- ${this.text(text)}`, firstWidth, restWidth, "regular", size, this.measure);
    lines.forEach((line, i) =>
      this.push(
        i === 0 ? "B" : "BC",
        [piece(i === 0 ? BULLET_X : BULLET_TEXT_X, line, "regular", size, "text")],
        section,
        i < lines.length - 1,
      ),
    );
  }

  skills(label: string, items: string[], section: number) {
    const size = SIZES.skills;
    const head = `${this.text(label)}: `;
    const headWidth = this.measure(head, "bold", size);
    const width = RIGHT - PAGE.margin;
    const list = this.text(items.join(", "));
    const lines = list ? wrap(list, width - headWidth, width, "regular", size, this.measure) : [];
    if (lines.length === 0) {
      this.push("S", [piece(PAGE.margin, head.trimEnd(), "bold", size, "text")], section);
      return;
    }
    lines.forEach((line, i) => {
      const pieces =
        i === 0
          ? [
              piece(PAGE.margin, head, "bold", size, "text"),
              piece(PAGE.margin + headWidth, line, "regular", size, "text"),
            ]
          : [piece(PAGE.margin, line, "regular", size, "text")];
      this.push(i === 0 ? "S" : "SC", pieces, section, i < lines.length - 1);
    });
  }

  /** Short items on shared lines, bold, separated by " | " (certifications). */
  inline(items: string[], section: number) {
    const size = SIZES.inline;
    const sep = " | ";
    const sepWidth = this.measure(sep, "regular", size);
    const width = RIGHT - PAGE.margin;
    const lines: Piece[][] = [];
    let line: Piece[] = [];
    let x = PAGE.margin;
    for (const raw of items) {
      const item = this.text(raw);
      const w = this.measure(item, "bold", size);
      if (line.length && x + sepWidth + w > PAGE.margin + width) {
        lines.push(line);
        line = [];
        x = PAGE.margin;
      }
      if (line.length) {
        line.push(piece(x, sep, "regular", size, "text"));
        x += sepWidth;
      }
      line.push(piece(x, item, "bold", size, "text"));
      x += w;
    }
    if (line.length) lines.push(line);
    lines.forEach((pieces, i) => this.push(i === 0 ? "I" : "IC", pieces, section, i < lines.length - 1));
  }
}

function piece(x: number, text: string, style: FontStyle, size: number, color: ColorName): Piece {
  return { x, text, style, size, color };
}

/** A section reads best inline when it is only a few short bullets (certifications). */
function isInlineSection(section: ResumeSection): boolean {
  return (
    sectionRole(section.heading) === "certifications" &&
    section.entries.length === 0 &&
    section.blocks.length > 0 &&
    section.blocks.every((b) => b.kind === "bullet" && b.text.length <= 60)
  );
}

function buildRows(resume: Resume, measure: Measure, norm: (t: string) => string): Row[] {
  const b = new RowBuilder(measure, norm);
  resume.sections.forEach((section, index) => {
    if (section.heading.trim()) b.heading(section.heading, index);
    b.blocks(section.blocks, index, isInlineSection(section));
    for (const entry of section.entries) b.entry(entry, index);
    // A section's last row never holds the next section on its page.
    const last = b.rows.at(-1);
    if (last && last.section === index) last.keepNext = false;
  });
  return b.rows;
}

/* --------------------------------------------------------------- paginate */

export interface Layout {
  pages: LaidOutPage[];
}

export function layoutResume(resume: Resume, options: LayoutOptions): Layout {
  const { measure } = options;
  const norm = options.normalize ?? ((t: string) => t);
  const h = resume.header;
  const name = norm(plainInline(h.name));
  const headline = norm(plainInline(h.headline ?? ""));
  const pages: LaidOutPage[] = [];
  const text = (
    x: number,
    y: number,
    s: string,
    style: FontStyle,
    size: number,
    color: ColorName,
  ): TextOp => ({
    type: "text",
    x,
    y,
    text: s,
    style,
    size,
    color,
  });
  const rule = (y: number): RuleOp => ({
    type: "rule",
    x1: PAGE.margin,
    x2: RIGHT,
    y,
    width: 0.75,
    color: "rule",
  });

  // Page 1: the header block.
  const first: LaidOutPage = { ops: [] };
  pages.push(first);
  let y = PAGE.top;
  const width = RIGHT - PAGE.margin;
  if (name) first.ops.push(text(PAGE.margin, y, name.toUpperCase(), "bold", SIZES.name, "navy"));
  const contact = norm(plainInline(contactLine(h)));
  if (contact) {
    const lines = wrap(contact, width, width, "regular", SIZES.contact, measure);
    lines.forEach((line, i) => {
      y -= i === 0 ? 12.2 : 11;
      first.ops.push(text(PAGE.margin, y, line, "regular", SIZES.contact, "muted"));
    });
  }
  if (headline) {
    wrap(headline.toUpperCase(), width, width, "bold", SIZES.headline, measure).forEach((line, i) => {
      y -= i === 0 ? (contact ? 16.9 : 18) : 13;
      first.ops.push(text(PAGE.margin, y, line, "bold", SIZES.headline, "text"));
    });
  }
  y -= 8.2;
  first.ops.push(rule(y));
  const ruleY = y;

  const rows = buildRows(resume, measure, norm);
  let page = first;
  let prev = null as Kind | null;
  /** Rows placed on the current page (0 = a fresh page: never break before the first). */
  let placed = 0;
  let lastSection = -1;

  const topFor = (row: Row): number =>
    pages.length === 1 ? ruleY - (row.kind === "H" ? 19.2 : 16) : PAGE.continuedTop;
  const baselineFor = (row: Row, prevKind: Kind | null, from: number, fresh: boolean): number =>
    fresh || prevKind === null ? topFor(row) : from - gapBetween(prevKind, row.kind);

  const newPage = () => {
    page = { ops: [] };
    pages.push(page);
    const running = [name.toUpperCase(), shortHeadline(headline).toUpperCase()].filter(Boolean).join(" | ");
    if (running) page.ops.push(text(PAGE.margin, PAGE.runningY, running, "bold", SIZES.running, "navy"));
    page.ops.push(rule(PAGE.runningRuleY));
    placed = 0;
    prev = null;
  };

  const place = (row: Row, at: number) => {
    for (const p of row.pieces) page.ops.push(text(p.x, at, p.text, p.style, p.size, p.color));
    y = at;
    prev = row.kind;
    placed++;
    lastSection = row.section;
  };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    let end = i;
    while (rows[end].keepNext && end + 1 < rows.length) end++;
    // Where the chain's last row would land on this page.
    let yy = y;
    let pk = prev;
    for (let j = i; j <= end; j++) {
      yy = baselineFor(rows[j], pk, yy, placed === 0 && j === i);
      pk = rows[j].kind;
    }
    if (yy < PAGE.bottom && placed > 0) {
      newPage();
      // A section that carries on gets its heading again, marked as continued.
      if (row.kind !== "H" && row.section === lastSection) {
        const heading = resume.sections[row.section]?.heading ?? "";
        if (heading.trim()) {
          const label = `${norm(plainInline(heading)).toUpperCase()} - CONTINUED`;
          place(
            {
              kind: "H",
              pieces: [piece(PAGE.margin, label, "bold", SIZES.heading, "navy")],
              keepNext: true,
              section: row.section,
            },
            PAGE.continuedTop,
          );
        }
      }
    }
    place(row, baselineFor(row, prev, y, placed === 0));
  }

  // Footer on every page.
  const footerLeft = [name, headline.replace(/\s*\|\s*/g, " - ")].filter(Boolean).join(" | ");
  pages.forEach((p, i) => {
    if (footerLeft)
      p.ops.push(text(PAGE.footerMargin, PAGE.footerY, footerLeft, "regular", SIZES.footer, "muted"));
    const label = `Page ${i + 1}`;
    const w = measure(label, "regular", SIZES.footer);
    p.ops.push(
      text(PAGE.width - PAGE.footerMargin - w, PAGE.footerY, label, "regular", SIZES.footer, "muted"),
    );
  });

  return { pages };
}

/** The page's text in reading order (top to bottom, then left to right). */
export function pageText(page: LaidOutPage): string[] {
  const texts = page.ops.filter((o): o is TextOp => o.type === "text");
  const lines = new Map<number, TextOp[]>();
  for (const t of texts) {
    const key = Math.round(t.y * 10) / 10;
    lines.set(key, [...(lines.get(key) ?? []), t]);
  }
  return [...lines.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, ops]) =>
      ops
        .sort((a, b) => a.x - b.x)
        .map((o) => o.text)
        .join(""),
    );
}
