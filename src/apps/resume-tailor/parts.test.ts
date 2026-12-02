import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allText, HOW_IT_WORKS, SAMPLE, STEPS } from "./parts";
import { SAMPLE_POSTING, SAMPLE_RESUME, SAMPLE_TEMPLATE } from "./sample";
import { BLANK_TEMPLATE } from "./template";

const dir = import.meta.dirname;
const files = readdirSync(dir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name !== "parts.test.ts")
  .map((entry) => entry.name);
/** The private build's saved-jobs screens: they call the API, but leak nothing either. */
const privateFiles = readdirSync(join(dir, "private-ai")).map((name) => `private-ai/${name}`);
const read = (name: string) => readFileSync(join(dir, name), "utf8");

/** Things this public page must never contain. Checked against every file here (except this test). */
const LEAKS: [string, RegExp][] = [
  ["a network host name", /\.ts\.net|\.local\b|\b[a-z]+-pc\b/i],
  ["the VPN product's name", /tailscale|funnel/i],
  ["a port number", /localhost|:\d{4,5}\b|\bport \d+/i],
  ["an IP address", /\b\d{1,3}(\.\d{1,3}){3}\b/],
  ["a Windows path", /\b[A-Z]:\\/],
  ["a service manager or account", /\bnssm\b|nt service|scheduled task/i],
  ["a web address", /https?:\/\//i],
  ["the owner's name or handle", /vekbui|\bbui\b|tommy/i],
  ["a real email domain", /@(?!example\.com)[a-z0-9-]+\.[a-z]{2,}/i],
];

/** Network calls of any kind: resume and posting text must never leave the browser. */
const NETWORK: [string, RegExp][] = [
  ["fetch", /\bfetch\s*\(/],
  ["XMLHttpRequest", /XMLHttpRequest/],
  ["sendBeacon", /sendBeacon/],
  ["WebSocket", /WebSocket/],
  ["EventSource", /EventSource/],
  ["the API client", /@\/api\b|\/api\//],
  ["a remote import", /import\s*\(\s*["'`]\s*(?:https?:)?\/\//],
];

const scan = (text: string, rules: [string, RegExp][]) =>
  rules.filter(([, re]) => re.test(text)).map(([what]) => what);

describe("resume tailor: public page safety", () => {
  it("leaks nothing private in any file", () => {
    const problems = files.flatMap((name) => scan(read(name), LEAKS).map((what) => `${name}: ${what}`));
    expect(problems).toEqual([]);
  });

  it("leaks nothing private in the private-build folder either", () => {
    expect(privateFiles.length).toBeGreaterThan(3);
    const problems = privateFiles.flatMap((name) =>
      scan(read(name), LEAKS).map((what) => `${name}: ${what}`),
    );
    expect(problems).toEqual([]);
  });

  it("makes no network calls in the app's code", () => {
    const code = files.filter((name) => /\.tsx?$/.test(name) && !name.includes(".test."));
    expect(code.length).toBeGreaterThan(5);
    const problems = code.flatMap((name) => scan(read(name), NETWORK).map((what) => `${name}: ${what}`));
    expect(problems).toEqual([]);
  });

  it("this guard would catch each kind of network call", () => {
    for (const sample of [
      "await fetch('/x')",
      "new XMLHttpRequest()",
      "navigator.sendBeacon('/x')",
      "new WebSocket('wss://x')",
    ])
      expect(scan(sample, NETWORK)).not.toEqual([]);
  });

  it("says nothing on the page about AI or rewriting", () => {
    const problems = allText().filter((text) =>
      /\bAI\b|artificial intelligence|\bLLM\b|\bGPT\b|rewrit/i.test(text),
    );
    expect(problems).toEqual([]);
  });

  it("explains, in the first person, that nothing leaves the browser", () => {
    expect(HOW_IT_WORKS.lead).toMatch(/^I built this to tailor my own resume/);
    expect(HOW_IT_WORKS.lead).toMatch(/nothing you paste is uploaded/);
    expect(STEPS.resume.note).toBe("Stays in your browser. Nothing is uploaded.");
    expect(STEPS.match.scoreNote).toMatch(/estimate/i);
  });

  it("keeps the shown example fictional and says it is sample data", () => {
    expect(SAMPLE.note).toMatch(/sample data/i);
    expect(SAMPLE.note).toMatch(/Nothing is saved/);
    // The plain sample, its template version and the blank template: reserved example contacts only.
    const samples = [SAMPLE_RESUME, SAMPLE_TEMPLATE, BLANK_TEMPLATE].join("\n");
    for (const email of samples.match(/[\w.+-]+@[\w.-]+/g) ?? []) expect(email).toMatch(/@example\.com$/);
    for (const phone of samples.match(/\(?\d{3}\)?[ -]\d{3}-\d{4}|\b\d{3}-\d{4}\b/g) ?? [])
      expect(phone).toMatch(/^\(?555\)?[ -]01|^555-01|^010-/);
    for (const link of samples.match(/\b[\w-]+\.(?:com|org|net|io)\/\S+/g) ?? [])
      expect(link).toMatch(/^(example\.com|linkedin\.com\/in\/yourname|github\.com\/yourname)/);
    const text = [samples, SAMPLE_POSTING].join("\n");
    expect(text).not.toMatch(/vekbui|\bVe\b|tommy|\bbui\b/i);
  });
});
