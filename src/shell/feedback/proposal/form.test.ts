import { describe, expect, it } from "vitest";
import { emptyForm, formOf, isValid, sameProposal, toProposal, validate } from "./form";

describe("proposal form", () => {
  it("needs a name and a summary, within the contract's caps", () => {
    expect(validate(emptyForm())).toEqual({ name: "Give it a name.", summary: "Say what it does." });
    const long = { ...emptyForm(), name: "n".repeat(61), summary: "s".repeat(1001) };
    expect(validate(long)).toEqual({ name: "At most 60 characters.", summary: "At most 1000 characters." });
    const ok = { ...emptyForm(), name: "Sample app", summary: "Sample summary" };
    expect(isValid(validate(ok))).toBe(true);
    expect(validate({ ...ok, mustHaves: ["fine", "m".repeat(201)] }).mustHaves).toEqual({
      1: "At most 200 characters.",
    });
  });

  it("builds the API proposal: trimmed, blank must-haves dropped, visibility from the tab", () => {
    const form = {
      name: "  Sample app ",
      summary: " Does a sample thing. ",
      audience: "recruiters" as const,
      mustHaves: [" one ", "", "  ", "two"],
    };
    expect(toProposal(form, "public")).toEqual({
      visibility: "public",
      name: "Sample app",
      summary: "Does a sample thing.",
      audience: "recruiters",
      mustHaves: ["one", "two"],
    });
  });

  it("round-trips a saved proposal and compares proposals by value", () => {
    const p = toProposal({ name: "A", summary: "B", audience: "anyone", mustHaves: [] }, "private");
    expect(formOf(p).mustHaves).toEqual([""]);
    expect(sameProposal(p, { ...p, mustHaves: [] })).toBe(true);
    expect(sameProposal(p, { ...p, audience: "me" })).toBe(false);
    expect(sameProposal(null, p)).toBe(false);
  });
});
