import { describe, expect, it } from "vitest";
import { appForRef, LIBRARY_REFS } from "../refs.ts";
import { buildItem, componentName, partFor, routeFor, viewportFor } from "./payload.ts";

// commons-api's APP_ID (src/apps/feedback/model.ts).
const APP_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

describe("feedback payload", () => {
  it("names the component from the story title", () => {
    expect(componentName("UI/Button")).toBe("Button");
    expect(componentName("Approvals/Proposal row")).toBe("Proposal row");
    expect(componentName("Solo")).toBe("Solo");
  });

  it("builds the area part, within 120 characters", () => {
    expect(partFor({ id: "ui-button--primary", title: "UI/Button" })).toBe(
      "component: Button (ui-button--primary)",
    );
    const long = partFor({ id: `x--${"y".repeat(40)}`, title: `A/${"Very long name ".repeat(10)}` });
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long).toMatch(/^component: Very long name.*… \(x--y+\)$/);
  });

  it("maps each ref to an app id the API accepts", () => {
    for (const ref of LIBRARY_REFS) expect(ref.app).toMatch(APP_ID);
    expect(appForRef("portfolio")).toBe("portfolio");
    expect(appForRef("nfc-controls")).toBe("nfc-controls");
    expect(appForRef("design-system")).toBe("design-system");
    expect(appForRef(undefined)).toBe("commons");
  });

  it("keeps the route printable ASCII, at most 500 characters", () => {
    expect(routeFor("/components/", "?path=/story/commons_ui-button--primary")).toBe(
      "/components/?path=/story/commons_ui-button--primary",
    );
    expect(routeFor("/components/", "?q=a b")).toBe("/components/?q=a%20b");
    expect(routeFor("/components/", `?${"a".repeat(600)}`)).toHaveLength(500);
  });

  it("calls a canvas under 640px mobile", () => {
    expect(viewportFor(390)).toBe("mobile");
    expect(viewportFor(1440)).toBe("desktop");
    expect(viewportFor(0)).toBe("desktop");
  });

  it("builds one item about a composed story", () => {
    const item = buildItem(
      { id: "primitives-button--all-states", title: "Primitives/Button", refId: "portfolio" },
      "  Sample note.  ",
      {
        pathname: "/components/",
        search: "?path=/story/portfolio_primitives-button--all-states",
        width: 390,
      },
    );
    expect(item).toEqual({
      note: "Sample note.",
      area: { app: "portfolio", part: "component: Button (primitives-button--all-states)" },
      route: "/components/?path=/story/portfolio_primitives-button--all-states",
      viewport: "mobile",
    });
  });
});
