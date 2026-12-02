import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";
import { allText, ENTRIES, formatDate, PROJECT_ORDER } from "./parts";

/**
 * Things this public page must never say. Checked against every string on the
 * page and every source file in this folder (except this test).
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
  ["an address or link", /https?:\/\/|github\.com|www\./i],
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

function scan(text: string): string[] {
  return LEAKS.filter(([, pattern]) => pattern.test(text)).map(([what]) => what);
}

describe("changelog content", () => {
  it("says nothing that would help someone reach or attack the server", () => {
    const problems = allText().flatMap((text) => scan(text).map((what) => `${what}: ${text}`));
    expect(problems).toEqual([]);
  });

  it("keeps the source files in this folder clean too", () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir).filter((name) => name !== "parts.test.ts");
    const problems = files.flatMap((name) =>
      scan(readFileSync(join(dir, name), "utf8")).map((what) => `${name}: ${what}`),
    );
    expect(problems).toEqual([]);
  });

  it("catches the leaks it is meant to catch", () => {
    for (const bad of [
      "runs on server-pc",
      "behind Tailscale Funnel",
      "listens on :8790",
      "builds on Sonnet",
      "see github.com/someone",
      "the ops hub watches it",
      "the stock checker bot",
      "cost $0.20",
      "in D:\\services",
      "bumped to 0.40.16",
    ])
      expect(scan(bad), bad).not.toEqual([]);
  });

  it("speaks in the first person, never the owner's name", () => {
    expect([manifest.description, ...allText()].filter((text) => /\bVe\b/.test(text))).toEqual([]);
    expect(manifest.description).toMatch(/^What I've shipped lately/);
  });

  it("has 15 to 25 entries, newest first, each with real dates, a known project and both lines", () => {
    expect(ENTRIES.length).toBeGreaterThanOrEqual(15);
    expect(ENTRIES.length).toBeLessThanOrEqual(25);
    const dates = ENTRIES.map((entry) => entry.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(new Set(ENTRIES.map((entry) => entry.id)).size).toBe(ENTRIES.length);
    for (const entry of ENTRIES) {
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(entry.date))).toBe(false);
      expect(PROJECT_ORDER).toContain(entry.project);
      expect(entry.problem.length).toBeGreaterThan(20);
      expect(entry.shipped.length).toBeGreaterThan(20);
    }
  });

  it("formats dates without the time zone moving the day", () => {
    expect(formatDate("2026-11-27")).toBe("Nov 27, 2026");
    expect(formatDate("2026-12-02")).toBe("Dec 2, 2026");
  });
});
