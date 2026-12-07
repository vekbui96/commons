import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import {
  dueState,
  errorText,
  groupByStage,
  hours,
  localDate,
  money,
  parseHours,
  parseMoney,
  shortDate,
} from "./model";
import { createFakeConsulting } from "./fakeConsulting";

describe("consulting model", () => {
  it("shows integer cents as USD", () => {
    expect(money(450000)).toBe("$4,500.00");
    expect(money(450000, { whole: true })).toBe("$4,500");
    expect(money(12345, { whole: true })).toBe("$123.45");
    expect(money(0)).toBe("$0.00");
    expect(money(null)).toBe("No value yet");
  });

  it("reads typed amounts as cents", () => {
    expect(parseMoney("1,200")).toBe(120000);
    expect(parseMoney("$12.5")).toBe(1250);
    expect(parseMoney("0.07")).toBe(7);
    expect(parseMoney("12.345")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("")).toBeNull();
  });

  it("shows minutes as hours and reads hours as whole minutes", () => {
    expect(hours(90)).toBe("1.5 h");
    expect(hours(120)).toBe("2 h");
    expect(hours(20)).toBe("0.33 h");
    expect(parseHours("1.5")).toBe(90);
    expect(parseHours("1:30")).toBe(90);
    expect(parseHours("0,25")).toBe(15);
    expect(parseHours("0.01")).toBe(1);
    expect(parseHours("0")).toBeNull();
    expect(parseHours("25")).toBeNull();
    expect(parseHours("x")).toBeNull();
  });

  it("uses the local calendar date", () => {
    expect(localDate(new Date(2026, 0, 3, 23, 30))).toBe("2026-01-03");
    expect(shortDate("2026-12-08", "2026-12-05")).toBe("Dec 8");
    expect(shortDate("2027-01-02", "2026-12-05")).toBe("Jan 2, 2027");
  });

  it("flags a next step that is overdue, due today or missing", () => {
    const today = "2026-12-05";
    const deal = { open: true, nextStep: "Call", nextDate: "2026-12-04" };
    expect(dueState(deal, today)).toBe("overdue");
    expect(dueState({ ...deal, nextDate: today }, today)).toBe("today");
    expect(dueState({ ...deal, nextDate: "2026-12-09" }, today)).toBe("later");
    expect(dueState({ ...deal, nextStep: null }, today)).toBe("missing");
    expect(dueState({ ...deal, nextDate: null }, today)).toBe("missing");
    expect(dueState({ ...deal, open: false }, today)).toBeNull();
  });

  it("groups deals by stage in pipeline order", () => {
    const fake = createFakeConsulting();
    fake.seed();
    const { open, closed } = groupByStage([...fake.deals.values()]);
    expect(open.map((g) => g.stage)).toEqual(["lead", "talking", "proposal_sent", "active"]);
    expect(closed.map((g) => g.stage)).toEqual(["done", "lost"]);
    expect(open.find((g) => g.stage === "lead")!.deals).toHaveLength(2);
    expect(open.find((g) => g.stage === "lead")!.valueCents).toBe(150000);
  });

  it("words API errors plainly", () => {
    expect(errorText(new ApiError(409, "deal_not_active", "/x"))).toMatch(/deal is Active./);
    expect(errorText(new ApiError(400, "invalid_field", "/x", { field: "lostReason" }))).toBe(
      "Check the lost reason.",
    );
    expect(errorText(new ApiError(409, "duplicate_number", "/x"))).toMatch(/already has that number/);
    expect(errorText(new TypeError("Failed to fetch"))).toMatch(/Couldn't reach/);
  });
});
