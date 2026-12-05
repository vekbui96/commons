/**
 * Storybook only (never imported by the app): the wrapper every 3D studio story
 * renders in (the app's root class, so its CSS and tones apply) and the
 * synthetic sample data. Nothing here is real.
 */
import { createElement } from "react";
import type { Decorator } from "@storybook/react-vite";
import { createFakeStudio, sampleSpec, SAMPLE_PARAMS } from "./fakeStudio";
import type { Version } from "./types";
import "./3d-studio.css";

export const inStudio: Decorator = (Story) =>
  createElement("div", { className: "s3d", style: { maxWidth: "70rem" } }, createElement(Story));

export { sampleSpec, SAMPLE_PARAMS };

/** The seeded sample projects' versions (full), oldest first. */
export function sampleVersions(): Version[] {
  const fake = createFakeStudio({ now: () => "2026-12-05T12:00:00.000Z" });
  fake.seed();
  return [...fake.versions.values()].sort((a, b) => a.n - b.n);
}
