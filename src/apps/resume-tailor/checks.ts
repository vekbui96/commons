/**
 * Plain-text format checks that matter to a keyword-based ATS. Pure functions.
 * Each check passes or asks the user to take a look; none of them is a verdict.
 */
import { coreTitleWords } from "./extract";
import { parseResume, type ParsedResume } from "./resume";
import { squash } from "./terms";

export type CheckStatus = "pass" | "warn";

export interface FormatCheck {
  id: "headings" | "dates" | "contact" | "layout" | "length" | "title";
  label: string;
  status: CheckStatus;
  detail: string;
}

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";

/** Date styles a resume might use, most specific first. */
const DATE_STYLES: [string, RegExp][] = [
  ["Month Year (Mar 2021)", new RegExp(`\\b${MONTH}\\s+(?:19|20)\\d{2}\\b`, "gi")],
  ["MM/YYYY (03/2021)", /\b(?:0?[1-9]|1[0-2])\/(?:19|20)\d{2}\b/g],
  ["YYYY-MM (2021-03)", /\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])\b/g],
  ["MM/YY (03/21)", /\b(?:0?[1-9]|1[0-2])\/\d{2}\b(?!\/)/g],
];
const YEAR_ONLY_RANGE = /\b(?:19|20)\d{2}\s*(?:-|–|—|to)\s*(?:(?:19|20)\d{2}|present|current|now)\b/gi;

/** Which date styles the resume uses, for date ranges and single dates. */
export function dateStyles(text: string): string[] {
  let rest = text;
  const used: string[] = [];
  for (const [name, re] of DATE_STYLES) {
    if (re.test(rest)) used.push(name);
    re.lastIndex = 0;
    rest = rest.replace(re, " ");
  }
  if (YEAR_ONLY_RANGE.test(rest)) used.push("Year only (2019 – 2021)");
  YEAR_ONLY_RANGE.lastIndex = 0;
  return used;
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3}[\s.-]?\d{3,4}\b/;
const PROFILE_LINK = /\b(?:linkedin\.com\/|github\.com\/|www\.)\S+/i;

/** Box drawing, emoji, private-use and other characters an ATS may drop or garble. */
const ODD_CHARS = /[─-╿▀-▟-�\u{1F000}-\u{1FAFF}☀-➿]/gu;

function headingCheck(parsed: ParsedResume): FormatCheck {
  const kinds = new Set(parsed.sections.map((s) => s.kind));
  const missing = (["experience", "education", "skills"] as const).filter((k) => !kinds.has(k));
  const unusual = parsed.sections.filter((s) => s.kind === "other").map((s) => s.heading);
  const names: Record<string, string> = {
    experience: "Experience",
    education: "Education",
    skills: "Skills",
  };
  if (missing.length === 0 && unusual.length === 0)
    return {
      id: "headings",
      label: "Standard section headings",
      status: "pass",
      detail: "Found Experience, Education and Skills.",
    };
  const parts: string[] = [];
  if (missing.length)
    parts.push(
      `I couldn't find ${missing.map((k) => names[k]).join(", ")}. Use the standard names so an ATS can file each part.`,
    );
  if (unusual.length) parts.push(`Unusual heading${unusual.length > 1 ? "s" : ""}: ${unusual.join(", ")}.`);
  return { id: "headings", label: "Standard section headings", status: "warn", detail: parts.join(" ") };
}

function dateCheck(text: string): FormatCheck {
  const styles = dateStyles(text);
  if (styles.length === 0)
    return {
      id: "dates",
      label: "Consistent dates",
      status: "warn",
      detail: "I couldn't find any dates. Add start and end dates to each role.",
    };
  if (styles.length === 1)
    return {
      id: "dates",
      label: "Consistent dates",
      status: "pass",
      detail: `One style throughout: ${styles[0]}.`,
    };
  return {
    id: "dates",
    label: "Consistent dates",
    status: "warn",
    detail: `Mixed styles: ${styles.join("; ")}. Pick one.`,
  };
}

function contactCheck(text: string): FormatCheck {
  const top = text.split("\n").slice(0, 12).join("\n");
  const has = { email: EMAIL.test(text), phone: PHONE.test(text), link: PROFILE_LINK.test(text) };
  const missing = [!has.email && "an email address", !has.phone && "a phone number"].filter(Boolean);
  if (missing.length)
    return {
      id: "contact",
      label: "Contact details",
      status: "warn",
      detail: `Add ${missing.join(" and ")} near the top.`,
    };
  if (!EMAIL.test(top))
    return {
      id: "contact",
      label: "Contact details",
      status: "warn",
      detail: "Your email is there, but not near the top. Move it up.",
    };
  return {
    id: "contact",
    label: "Contact details",
    status: "pass",
    detail: has.link ? "Email, phone and a profile link found." : "Email and phone found.",
  };
}

function layoutCheck(text: string): FormatCheck {
  const lines = text.split("\n");
  const signs: string[] = [];
  if (lines.some((line) => line.includes("\t"))) signs.push("tab characters (often from tables or columns)");
  if (lines.filter((line) => (line.match(/\|/g) ?? []).length >= 2).length >= 2)
    signs.push("several lines with | dividers (a table?)");
  if (lines.filter((line) => /\S {4,}\S/.test(line)).length >= 2)
    signs.push("wide gaps inside lines (side-by-side columns?)");
  const odd = [...new Set(text.match(ODD_CHARS) ?? [])];
  if (odd.length) signs.push(`unusual characters: ${odd.slice(0, 6).join(" ")}`);
  if (signs.length === 0)
    return {
      id: "layout",
      label: "Plain layout",
      status: "pass",
      detail: "No signs of tables, columns or unusual characters.",
    };
  return {
    id: "layout",
    label: "Plain layout",
    status: "warn",
    detail: `Found ${signs.join("; ")}. A single plain column reads best.`,
  };
}

function lengthCheck(text: string): FormatCheck {
  const words = squash(text).split(" ").filter(Boolean).length;
  const pages = Math.max(1, Math.round(words / 500));
  const size = `${words} words, about ${pages} page${pages > 1 ? "s" : ""}`;
  if (words < 200)
    return {
      id: "length",
      label: "Length",
      status: "warn",
      detail: `${size}. That's short; add results to each role.`,
    };
  if (words > 1100)
    return {
      id: "length",
      label: "Length",
      status: "warn",
      detail: `${size}. That's long; keep the last 10 years and cut older detail.`,
    };
  return { id: "length", label: "Length", status: "pass", detail: `${size}.` };
}

/** The title words that matter: the posting title without seniority words. */
export const coreTitle = coreTitleWords;

/** The resume's headline and summary: the first lines and the Summary section. */
export function headlineText(parsed: ParsedResume): string {
  const summary = parsed.sections.find((s) => s.kind === "summary");
  const top = parsed.lines.slice(0, 6);
  const body = summary ? parsed.lines.slice(summary.start, summary.end + 1) : [];
  return [...top, ...body].join("\n");
}

function titleCheck(parsed: ParsedResume, title: string | null): FormatCheck {
  const label = "Title matches the posting";
  if (!title)
    return {
      id: "title",
      label,
      status: "pass",
      detail: "I couldn't find a job title in the posting, so there is nothing to compare.",
    };
  const head = headlineText(parsed).toLowerCase();
  if (head.includes(title.toLowerCase()))
    return { id: "title", label, status: "pass", detail: `Your headline or summary uses "${title}".` };
  const core = coreTitle(title);
  if (core && head.includes(core.toLowerCase()))
    return {
      id: "title",
      label,
      status: "pass",
      detail: `Your headline or summary says "${core}"; the posting says "${title}".`,
    };
  return {
    id: "title",
    label,
    status: "warn",
    detail: `The posting's title, "${title}", isn't in your headline or summary. Use it there if it fits your experience.`,
  };
}

export function formatChecks(
  resume: string,
  postingTitle: string | null,
  parsed = parseResume(resume),
): FormatCheck[] {
  return [
    headingCheck(parsed),
    dateCheck(resume),
    contactCheck(resume),
    layoutCheck(resume),
    lengthCheck(resume),
    titleCheck(parsed, postingTitle),
  ];
}
