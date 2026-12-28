import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { publicApps } from "./testApps";
import { allText, BYLINE, ORDER } from "./parts";
import { guestCards } from "./guestCards";

/**
 * Things the public homepage must never say. Checked against its words, every public app's name and
 * description, and every source file here, in ../cards/ and in ../frame/ (except tests).
 */
const LEAKS: [string, RegExp][] = [
  ["a network host name", /\.ts\.net|\.local\b|\b[a-z]+-pc\b|tailnet/i],
  ["the VPN or tunnel product's name", /tailscale|funnel/i],
  ["a port number", /:\d{2,5}\b|\bport \d+/i],
  ["an IP address", /\b\d{1,3}(\.\d{1,3}){3}\b/],
  ["a Windows path", /\b[A-Z]:\\/],
  ["a service manager, account or task", /\bnssm\b|nt service|scheduled task|\bs4u\b|ve ?bui/i],
  ["a version number", /\bv?\d+\.\d+(\.\d+)?\b/],
  ["a clock time", /\b\d{1,2}(:\d{2})?\s?(am|pm)\b/i],
  ["a data file name", /\.(json|db|sqlite)\b/i],
  ["a script or doc file name", /\.(ps1|mjs|cjs|cs|md|ya?ml)\b/i],
  ["a model size", /\b\d+(\.\d+)?\s?[bg]b?\b/i],
  ["an address or link", /github\.com|www\./i],
  [
    "a repository or account name",
    /solid-website|personal-site-api|commons-(api|public|profiles|web)|vekbui96/i,
  ],
  ["a model name", /\b(sonnet|opus|haiku|gpt|llama|qwen|gemini)\b|claude-[a-z0-9]/i],
  ["a budget or usage number", /\$\s?\d|\d[\d,]*\s?(tokens|usd|dollars)\b|\btokens? used\b/i],
  ["a secret or token name", /\b[A-Z0-9]+_(KEY|TOKEN|SECRET)\b|api[_-]?key|\bpat\b/],
  ["the ops hub", /ops[ -]?hub|ops dashboard/i],
  ["another project on the server", /stock[- ]?checker|autobuy|ollama|mault|phash|palworld|openclaw/i],
  [
    "the private site or the live server map",
    /private commons|commons, private|private half|live server map|server-map/i,
  ],
];

/** A word that belongs to the private site's cards. */
const PRIVATE: [string, RegExp][] = [
  [
    "a private card",
    /consulting|nexus|loops-queue|component library|3d[- ]studio|private check|profiles editor/i,
  ],
];

/** The owner's name, in any text or file. The homepage's byline is the one exception, as that exact line. */
const NAMED: [string, RegExp][] = [["the owner's name", /(?<!['’])\bve\b|\bbui\b/i]];
const OWN_LINE = "I'm Ve Bui.";

const scan = (text: string, rules = [...LEAKS, ...PRIVATE, ...NAMED]) =>
  rules.filter(([, pattern]) => pattern.test(text)).map(([what]) => what);

const words = [
  ...allText().filter((text) => text !== OWN_LINE),
  ...publicApps.flatMap(({ manifest }) => [manifest.name, manifest.description]),
];

/** Code and stylesheets are full of decimals; the words above are checked for version numbers. */
// The design system package is named for its account; its import is allowed.
const source = (path: string) => readFileSync(path, "utf8").replaceAll("@vekbui96/design-system", "");
const SOURCE_RULES = [...LEAKS, ...PRIVATE, ...NAMED].filter(([what]) => what !== "a version number");

describe("the public homepage's words", () => {
  it("say nothing private, and nothing that would help someone attack the server", () => {
    expect(words.flatMap((text) => scan(text).map((what) => `${what}: ${text}`))).toEqual([]);
  });

  it("keep the source files here, in ../cards/ and in ../frame/ clean too", () => {
    const problems = [
      import.meta.dirname,
      join(import.meta.dirname, "..", "cards"),
      join(import.meta.dirname, "..", "frame"),
    ].flatMap((dir) =>
      readdirSync(dir)
        .filter((name) => !/\.test\.tsx?$/.test(name))
        .flatMap((name) => {
          const text = source(join(dir, name));
          // One time, in the homepage's own words; a second one, or one in another file, still fails.
          const own = dir === import.meta.dirname && name === "parts.ts";
          return scan(own ? text.replace(OWN_LINE, "") : text, SOURCE_RULES).map(
            (what) => `${name}: ${what}`,
          );
        }),
    );
    expect(problems).toEqual([]);
  });

  it("catch the leaks they are meant to catch", () => {
    for (const bad of [
      "runs on server-pc",
      "behind Tailscale Funnel",
      "listens on :8790",
      "see github.com/someone",
      "the ops hub watches it",
      "Consulting desk",
      "Nexus notes",
      "in D:\\services",
      "Ve Bui",
      "I'm Ve Bui. ",
      "Built by Ve",
    ])
      expect(scan(bad), bad).not.toEqual([]);
  });

  it("name the owner in the byline only, with nothing else about them", () => {
    expect(BYLINE).toBe(OWN_LINE);
    expect(allText().filter((text) => text.includes("Ve Bui"))).toEqual([OWN_LINE]);
    expect(words.flatMap((text) => scan(text, NAMED))).toEqual([]);
  });

  it("have a place and a line that fits the card for every public app", () => {
    const cards = guestCards(publicApps);
    expect(cards.map((card) => card.key)).toEqual(ORDER);
    for (const card of cards) {
      expect(card.line.length, card.key).toBeLessThanOrEqual(40);
      expect(card.name.length, card.key).toBeLessThanOrEqual(18);
    }
  });
});
