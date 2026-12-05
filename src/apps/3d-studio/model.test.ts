import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  clampParam,
  confirmMeasurement,
  diffVersions,
  editMeasurement,
  errorText,
  failedStep,
  formatValue,
  pictureProblem,
  resolveValues,
  sameValues,
  setupNote,
  specCounts,
  stateLabel,
  waitText,
} from "./model";
import { SAMPLE_PARAMS, sampleSpec } from "./fakeStudio";
import { RENDERER_OPTIONS } from "./viewer3d";
import type { Measurement, Param } from "./types";

const m = (over: Partial<Measurement> = {}): Measurement => ({
  id: "m1",
  label: "Width",
  value: 40,
  unit: "mm",
  source: "estimated",
  part: null,
  notes: "",
  ...over,
});

const num = (over: Partial<Param> = {}): Param => ({
  name: "w",
  type: "number",
  default: 40,
  min: 10,
  max: 120,
  step: 0.5,
  unit: "mm",
  label: null,
  group: null,
  options: null,
  ...over,
});

describe("spec checklist logic", () => {
  it("counts known, estimated and missing; a null value is missing whatever its tag", () => {
    expect(specCounts(sampleSpec())).toEqual({ known: 2, estimated: 2, missing: 2 });
    expect(specCounts({ measurements: [m({ value: null, source: "estimated" })] }).missing).toBe(1);
  });

  it("a typed number becomes Ve's own; blank is missing; nonsense changes nothing", () => {
    expect(editMeasurement(m({ value: null, source: "missing" }), "12,5")).toMatchObject({
      value: 12.5,
      source: "from-user",
    });
    expect(editMeasurement(m(), "")).toMatchObject({ value: null, source: "missing" });
    const row = m();
    expect(editMeasurement(row, "abc")).toBe(row);
    expect(editMeasurement(row, "40")).toBe(row); // unchanged keeps its tag
  });

  it("confirming an estimate makes it Ve's value", () => {
    expect(confirmMeasurement(m()).source).toBe("from-user");
    expect(confirmMeasurement(m({ value: null })).source).toBe("estimated");
  });
});

describe("parameters", () => {
  it("snaps to the range and step", () => {
    expect(clampParam(num(), 7)).toBe(10);
    expect(clampParam(num(), 500)).toBe(120);
    expect(clampParam(num(), 33.3)).toBe(33.5);
    expect(clampParam(num({ min: null, max: null, step: null }), 3.14159)).toBe(3.14159);
  });

  it("resolves values from the first source that fits, else the default", () => {
    const values = resolveValues(SAMPLE_PARAMS, { width: 90, cable_slot: "yes" }, { cable_slot: false });
    expect(values.width).toBe(90);
    expect(values.cable_slot).toBe(false);
    expect(values.depth).toBe(75);
    expect(sameValues(values, { ...values })).toBe(true);
    expect(sameValues(values, { ...values, width: 91 })).toBe(false);
  });

  it("diffs two versions' values in the newer one's order, with units", () => {
    const a = { params: SAMPLE_PARAMS, values: { width: 80, angle: 60 } };
    const b = { params: SAMPLE_PARAMS, values: { width: 90, angle: 60, cable_slot: false } };
    const changes = diffVersions(a, b);
    expect(changes.map((c) => c.name)).toEqual(["width", "cable_slot"]);
    expect(formatValue(changes[0]!.to, changes[0]!.unit)).toBe("90 mm");
    expect(formatValue(changes[1]!.from)).toBe("on");
    expect(formatValue(65, "°")).toBe("65°");
  });
});

describe("words", () => {
  it("labels states, waits, errors and setup gaps plainly", () => {
    expect(stateLabel({ state: "modelling", step: null })).toBe("Writing the model");
    expect(
      stateLabel({
        state: "modelling",
        step: { kind: "cad", round: 1, queuedAt: "", startedAt: "x", waitReason: null },
      }),
    ).toBe("Fix round 1");
    expect(stateLabel({ state: "spec_ready", step: null })).toBe("Check the spec");
    expect(waitText("daily_cap")).toMatch(/tomorrow/);
    expect(waitText(null)).toBeNull();
    expect(errorText("openscad_error")).toMatch(/OpenSCAD/);
    expect(errorText("something_new")).toMatch(/something_new/);
    expect(failedStep({ error: "runner_failed", spec: null, versions: [] })).toBe("spec");
    expect(failedStep({ error: "empty_geometry", spec: null, versions: [] })).toBe("render");
    expect(
      setupNote({
        renderer: { installed: false, queued: 0, active: null },
        runner: { installed: true },
        ai: { queued: 0, active: null },
        limits: {} as never,
      }),
    ).toMatch(/renderer/);
  });

  it("refuses pictures of the wrong type, too big, or one too many", () => {
    expect(pictureProblem({ type: "image/gif", size: 10 }, 0)).toMatch(/JPEG/);
    expect(pictureProblem({ type: "image/png", size: 4 * 1024 * 1024 }, 0)).toMatch(/3 MB/);
    expect(pictureProblem({ type: "image/png", size: 10 }, 3)).toMatch(/Up to 3/);
    expect(pictureProblem({ type: "image/webp", size: 10 }, 2)).toBeNull();
  });
});

describe("the 3D viewer", () => {
  it("keeps the drawing buffer, so a Live feedback screenshot shows the model", () => {
    expect(RENDERER_OPTIONS.preserveDrawingBuffer).toBe(true);
    const source = readFileSync(join(__dirname, "viewer3d.ts"), "utf8");
    expect(source).toMatch(/new WebGLRenderer\(RENDERER_OPTIONS\)/);
  });

  it("only viewer3d.ts imports three.js, and only lazily", () => {
    const dir = __dirname;
    for (const file of readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.(test|stories)\./.test(f))) {
      const src = readFileSync(join(dir, file), "utf8");
      if (file === "viewer3d.ts") continue;
      expect(src, file).not.toMatch(/from\s+["']three/);
      expect(src, file).not.toMatch(/import\s+["']three/);
      // Static imports of the viewer chunk would pull three.js into the app's main chunk.
      expect(src, file).not.toMatch(/from\s+["']\.\/viewer3d["']/);
    }
  });
});
