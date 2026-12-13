import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";
import * as parts from "./parts";
import { SOURCES } from "./content/sources";

/**
 * Public page leak guard (public-commons-page skill). This app links to public
 * game sources on purpose, so links are allowed only to the hosts below.
 */
const LEAKS: [string, RegExp][] = [
  ["a network host name", /\.ts\.net|\.local\b|\b[a-z]+-pc\b|tailnet/i],
  ["the VPN or tunnel product's name", /tailscale|funnel|cloudflared/i],
  ["a port number", /(?<!energy|"):\d{2,5}\b/i],
  ["an IP address", /\b\d{1,3}(\.\d{1,3}){3}\b/],
  ["a Windows path", /\b[A-Z]:\\/],
  ["a service manager, account or task", /\bnssm\b|nt service|scheduled task|\bs4u\b|ve ?bui/i],
  ["a GitHub link", /github\.com/i],
  [
    "a repository or account name",
    /solid-website|personal-site-api|commons-(api|public|profiles|web)|vekbui96/i,
  ],
  ["a model name", /\b(sonnet|opus|haiku|gpt-?\d|llama|qwen|gemini)\b|claude-[a-z0-9]/i],
  ["a budget or usage number", /\$\s?\d|\d[\d,]*\s?(tokens|usd|dollars)\b|\btokens? used\b/i],
  ["a secret or token name", /\b[A-Z0-9]+_(KEY|TOKEN|SECRET)\b|api[_-]?key/],
  ["the ops hub", /ops[ -]?hub|ops dashboard/i],
  ["another project on the server", /stock[- ]?checker|autobuy|ollama|mault|palworld|openclaw/i],
  ["the private site", /private commons|live server map/i],
];

const ALLOWED_HOSTS = [
  "playriftbound.com",
  "riftbound.leagueoflegends.com",
  "cmsassets.rgpub.io",
  "metafy.gg",
  "www.youtube.com",
  "riftbound.zone",
];

function scan(text: string): string[] {
  const found = LEAKS.filter(([, p]) => p.test(text)).map(([what]) => what);
  for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi))
    if (!ALLOWED_HOSTS.includes(m[1]!.toLowerCase())) found.push(`a link to ${m[1]}`);
  return found;
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

const pageStrings = (): string[] =>
  Object.values(parts).flatMap((v) =>
    typeof v === "string" ? [v] : Array.isArray(v) ? v : Object.values(v as object),
  );

describe("riftbound public page", () => {
  it("says nothing about the server, accounts or private systems", () => {
    const problems = [manifest.name, manifest.description, ...pageStrings()].flatMap((t) =>
      scan(String(t)).map((w) => `${w}: ${t}`),
    );
    expect(problems).toEqual([]);
  });

  it("keeps every source file and the card data clean", () => {
    const dir = import.meta.dirname;
    const problems = files(dir)
      .filter((f) => !f.endsWith(".test.ts") && !f.endsWith(".test.tsx"))
      .flatMap((f) => scan(readFileSync(f, "utf8")).map((w) => `${f}: ${w}`));
    expect(problems).toEqual([]);
  });

  it("catches the leaks it is meant to catch", () => {
    for (const bad of [
      "runs on server-pc",
      "behind Tailscale Funnel",
      "listens on :8790",
      "see github.com/someone",
      "the ops hub watches it",
      "cost $0.20",
      "in D:\\services",
      "vekbui96/commons-api",
      "https://example.org/x",
    ])
      expect(scan(bad), bad).not.toEqual([]);
    expect(scan("{energy:12}")).toEqual([]);
  });

  it("speaks in the first person, not about Ve", () => {
    const page = [manifest.description, ...pageStrings()].map(String);
    expect(page.filter((t) => /\bVe\b/.test(t))).toEqual([]);
  });

  it("links only to public sources over https", () => {
    for (const s of SOURCES) expect(ALLOWED_HOSTS).toContain(new URL(s.url).host);
  });

  it("carries the fan-content disclaimer and the tournament device rule", () => {
    expect(parts.DISCLAIMER.join(" ")).toContain(
      'created under Riot Games\' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.',
    );
    expect(parts.DISCLAIMER.join(" ")).toMatch(/electronic devices during a match/);
  });
});
