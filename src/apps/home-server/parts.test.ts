import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allText, FOOTER, ON_THE_SERVER, ON_THE_WEB, ZONE_ORDER, ZONES } from "./parts";

/**
 * Things this public page must never say. Checked against every string on the
 * page and every source file in this folder (except this test).
 */
const LEAKS: [string, RegExp][] = [
  ["a network host name", /\.ts\.net|\.local\b|\b[a-z]+-pc\b/i],
  ["the VPN product's name", /tailscale|funnel/i],
  ["a port number", /:\d{2,5}\b|\bport \d+/i],
  ["an IP address", /\b\d{1,3}(\.\d{1,3}){3}\b/],
  ["a Windows path", /\b[A-Z]:\\/],
  ["a service manager or account", /\bnssm\b|nt service|scheduled task/i],
  ["a version number", /\bv?\d+\.\d+(\.\d+)?\b/],
  ["a clock time", /\b\d{1,2}(:\d{2})?\s?(am|pm)\b/i],
  ["a data file name", /\.(json|db|sqlite)\b/i],
  ["a model size", /\b\d+(\.\d+)?\s?[bg]b?\b/i],
  ["an address", /https?:\/\//i],
  ["the ops hub or stock bot", /ops hub|\bstock\b|autobuy/i],
];

/**
 * The map explains kinds of things, never named ones. These project, product
 * and old part names must not come back anywhere on the page or in this folder.
 */
const NAMED: [string, RegExp][] = [
  ["a project name", /cardlens|pok[eé]mon|portfolio|commons|\bnfc\b/i],
  ["a host product", /github|windows/i],
  [
    "an old, concrete part name",
    /contact-form api|nfc-tag gateway|card-recognition|recognition engine|local ai model|language model|innovation loop|nightly backups/i,
  ],
];

function scan(text: string, rules = [...LEAKS, ...NAMED]): string[] {
  return rules.filter(([, pattern]) => pattern.test(text)).map(([what]) => what);
}

describe("server map content", () => {
  it("says nothing that would help someone reach or attack the server", () => {
    const problems = allText().flatMap((text) => scan(text).map((what) => `${what}: ${text}`));
    expect(problems).toEqual([]);
  });

  it("keeps the source files in this folder clean too", () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir).filter((name) => name !== "parts.test.ts");
    // Tests may spell out the names they forbid; the leak rules still apply to them.
    const problems = files.flatMap((name) =>
      scan(readFileSync(join(dir, name), "utf8"), name.includes(".test.") ? LEAKS : undefined).map(
        (what) => `${name}: ${what}`,
      ),
    );
    expect(problems).toEqual([]);
  });

  it("describes kinds of things, with a note on each", () => {
    const parts = [...ON_THE_WEB, ...ZONE_ORDER.flatMap((zone) => ON_THE_SERVER[zone].parts)];
    expect(parts.map((part) => part.name)).toEqual([
      "Public websites",
      "Apps for friends and customers",
      "Secure public tunnel",
      "Small public APIs",
      "Private tools",
      "Local data storage",
      "Background helpers",
      "Background jobs",
    ]);
    for (const part of parts) expect(part.note.length).toBeGreaterThan(20);
    expect(FOOTER).toBe("Simplified on purpose; details are left out for security.");
  });

  it("explains each zone's reach and principle, in the first person", () => {
    expect(ZONES.public.reach).toMatch(/one job/);
    expect(ZONES.private.reach).toMatch(/my own devices/);
    expect(ZONES.private.reach).toMatch(/admin is never public/);
    expect(ZONES.inside.reach).toMatch(/data stays home/);
  });

  it("names no project anywhere on the map", () => {
    const named = allText().filter((text) => NAMED.some(([, pattern]) => pattern.test(text)));
    expect(named).toEqual([]);
  });

  it("points every connection at a part on the map", () => {
    const parts = [...ON_THE_WEB, ...ZONE_ORDER.flatMap((zone) => ON_THE_SERVER[zone].parts)];
    const names = new Set(parts.map((part) => part.name));
    for (const part of parts) for (const target of part.reaches ?? []) expect(names).toContain(target);
  });
});
