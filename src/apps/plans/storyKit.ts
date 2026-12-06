/**
 * Storybook only (never imported by the app): the wrapper plans stories render
 * in and MADE-UP sample data from the fake (no real plan or map is here).
 */
import { createElement } from "react";
import type { Decorator } from "@storybook/react-vite";
import { createFakePlans, fakeFetch, sampleMap, samplePlans, type FakeOptions } from "./fakePlans";
import "./plans.css";

export const inPlans: Decorator = (Story) =>
  createElement("div", { className: "pl", style: { maxWidth: "82rem" } }, createElement(Story));

export { sampleMap, samplePlans };

/** Points window.fetch at the fake for a page story; returns the undo. */
export function withFakeApi(options: FakeOptions = {}) {
  return () => {
    const real = window.fetch;
    window.fetch = fakeFetch(createFakePlans(options));
    return () => {
      window.fetch = real;
    };
  };
}
