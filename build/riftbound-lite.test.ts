import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs without types
import { buildLite, FULL_PATH, LITE_PATH, readContent, snapshotText } from "../scripts/riftbound-lite.mjs";

describe("Riftbound lite card file", () => {
  it("is exactly what scripts/riftbound-lite.mjs builds from the full snapshot and the content", () => {
    const full = JSON.parse(readFileSync(FULL_PATH, "utf8"));
    const built = snapshotText(buildLite(full, readContent()));
    const onDisk = readFileSync(LITE_PATH, "utf8").replace(/\r\n/g, "\n");
    expect(onDisk === built, "out of date: run node scripts/riftbound-lite.mjs").toBe(true);
  });
});
