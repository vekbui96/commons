/**
 * The resume as a real PDF, made in the browser with pdf-lib and the standard
 * Helvetica fonts: real, selectable text in reading order (ATS-friendly), no
 * images of text, no network. Loaded lazily (`import("./pdf")`) so pdf-lib
 * stays out of the main bundle.
 */
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import { COLORS, layoutResume, type FontStyle, type Layout } from "./layout";
import type { Resume } from "./model";

/** Look-alikes for characters the standard fonts (WinAnsi) can't draw. */
const SUBSTITUTES: Record<string, string> = Object.fromEntries(
  (
    [
      [0x00a0, " "], // no-break space
      [0x2002, " "],
      [0x2003, " "],
      [0x2009, " "],
      [0x200b, ""], // zero-width space
      [0x2010, "-"], // hyphens and minus
      [0x2011, "-"],
      [0x2012, "-"],
      [0x2212, "-"],
      [0x2015, "—"],
      [0x2032, "'"],
      [0x2033, '"'],
      [0x2192, "->"],
      [0x2190, "<-"],
      [0x2264, "<="],
      [0x2265, ">="],
      [0x2248, "~"],
      [0x25aa, "•"], // other bullets as a bullet
      [0x25cf, "•"],
      [0x25e6, "•"],
      [0x2023, "•"],
      [0x2713, ""],
    ] as [number, string][]
  ).map(([code, sub]) => [String.fromCharCode(code), sub]),
);

/** Text the font can encode: known look-alikes, accents dropped, anything else left out. */
export function makeNormalizer(font: PDFFont): (text: string) => string {
  const supported = new Set(font.getCharacterSet());
  return (text: string) => {
    let out = "";
    for (const ch of text) {
      const code = ch.codePointAt(0) ?? 0;
      if (ch === "\n" || ch === "\t") out += " ";
      else if (supported.has(code)) out += ch;
      else if (ch in SUBSTITUTES) out += SUBSTITUTES[ch];
      else {
        const base = ch.normalize("NFKD").replace(/\p{M}/gu, "");
        out += [...base].every((c) => supported.has(c.codePointAt(0) ?? 0)) ? base : "";
      }
    }
    return out;
  };
}

export interface PdfOptions {
  /** Document title (metadata); defaults to "<Name> Resume". */
  title?: string;
}

/** Lays out and draws the resume; returns the PDF file's bytes. */
export async function resumePdf(resume: Resume, options: PdfOptions = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts: Record<FontStyle, PDFFont> = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  const normalize = makeNormalizer(fonts.regular);
  const layout: Layout = layoutResume(resume, {
    measure: (text, style, size) => fonts[style].widthOfTextAtSize(normalize(text), size),
    normalize,
  });

  for (const laid of layout.pages) {
    const page = doc.addPage([612, 792]);
    for (const op of laid.ops) {
      const [r, g, b] = COLORS[op.color];
      // style-guard-allow: a colour inside the PDF file (pdf-lib), not page CSS.
      const ink = rgb(r, g, b);
      if (op.type === "rule") {
        page.drawLine({
          start: { x: op.x1, y: op.y },
          end: { x: op.x2, y: op.y },
          thickness: op.width,
          color: ink,
        });
      } else if (op.text) {
        const face = fonts[op.style];
        page.drawText(op.text, { x: op.x, y: op.y, size: op.size, font: face, color: ink }); // style-guard-allow: PDF font, not CSS
      }
    }
  }

  const name = resume.header.name.trim();
  doc.setTitle(options.title ?? (name ? `${name} Resume` : "Resume"));
  if (name) doc.setAuthor(name);
  doc.setSubject("Resume");
  doc.setCreator("Resume tailor");
  doc.setProducer("Resume tailor");
  return doc.save();
}

/** The PDF as a Blob, ready to download. */
export async function resumePdfBlob(resume: Resume, options: PdfOptions = {}): Promise<Blob> {
  const bytes = await resumePdf(resume, options);
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}
