import { describe, expect, it } from "vitest";
import { dateStyles, formatChecks } from "./checks";
import { SAMPLE_RESUME } from "./sample.fixture";

const status = (resume: string, title: string | null = null) =>
  Object.fromEntries(formatChecks(resume, title).map((c) => [c.id, c.status]));

describe("format checks", () => {
  it("runs every check on the sample", () => {
    expect(status(SAMPLE_RESUME, "Senior Platform Engineer")).toEqual({
      headings: "pass",
      dates: "warn",
      contact: "pass",
      layout: "pass",
      length: "warn",
      title: "warn",
    });
  });

  it("names the mixed date styles", () => {
    expect(dateStyles(SAMPLE_RESUME)).toEqual(["Month Year (Mar 2021)", "MM/YYYY (03/2021)"]);
    expect(dateStyles("Jan 2020 – Mar 2022\nApr 2018 – Dec 2019")).toEqual(["Month Year (Mar 2021)"]);
    expect(dateStyles("2018 – 2021")).toEqual(["Year only (2019 – 2021)"]);
  });

  it("flags missing headings and contact details", () => {
    const checks = formatChecks("Some text without structure", null);
    expect(checks.find((c) => c.id === "headings")?.detail).toMatch(/Experience, Education, Skills/);
    expect(checks.find((c) => c.id === "contact")?.detail).toMatch(/email address and a phone number/);
  });

  it("spots signs of tables, columns and odd characters", () => {
    const layout = formatChecks(
      "Skills\tLevel\nGo | Python | Rust\nA | B | C\nLeft side      Right side\nMore     more\n★ Star",
      null,
    ).find((c) => c.id === "layout");
    expect(layout?.status).toBe("warn");
    expect(layout?.detail).toMatch(/tab characters/);
    expect(layout?.detail).toMatch(/\| dividers/);
    expect(layout?.detail).toMatch(/wide gaps/);
    expect(layout?.detail).toMatch(/★/);
  });

  it("passes the title check when the core title is there", () => {
    expect(status("Platform Engineer\nme@example.com", "Senior Platform Engineer").title).toBe("pass");
  });
});
