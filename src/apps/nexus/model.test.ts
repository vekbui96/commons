import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { ago, canCancel, errorText, healthBanner, isNotDeployed, provisionCommand } from "./model";

const err = (status: number, code?: string, body: Record<string, unknown> = {}) =>
  new ApiError(status, code, "/api/apps/nexus/x", body);

describe("model", () => {
  it("reads a 404 as not deployed, nothing else", () => {
    expect(isNotDeployed(err(404, "not_found"))).toBe(true);
    expect(isNotDeployed(err(503, "not_configured"))).toBe(false);
    expect(isNotDeployed(new Error("offline"))).toBe(false);
  });

  it("has a banner for every status but ok", () => {
    const h = { ok: false, alert: false, detail: "x", since: null };
    expect(healthBanner({ ...h, ok: true, status: "ok" })).toBeNull();
    expect(healthBanner({ ...h, status: "disabled" })?.title).toBe("Nexus is disabled");
    expect(healthBanner({ ...h, status: "misconfigured" })?.tone).toBe("danger");
    expect(healthBanner({ ...h, status: "degraded" })?.text).toContain("(x)");
  });

  it("words errors", () => {
    expect(errorText(err(503, "not_configured"))).toMatch(/no device key/);
    expect(errorText(err(409, "task_running"))).toMatch(/already started/);
    expect(errorText(err(400, "invalid_field", { field: "persona" }))).toMatch(/\(persona\)/);
    expect(errorText(err(500))).toBe("The server answered 500.");
    expect(errorText(new TypeError("fetch failed"))).toMatch(/didn't answer/);
  });

  it("says how long ago", () => {
    const now = Date.parse("2026-12-16T12:00:00Z");
    expect(ago(null, now)).toBe("never");
    expect(ago("2026-12-16T11:59:50Z", now)).toBe("just now");
    expect(ago("2026-12-16T11:55:00Z", now)).toBe("5 min ago");
    expect(ago(now - 3 * 3600_000, now)).toBe("3 h ago");
    expect(ago("2026-12-13T12:00:00Z", now)).toBe("3 d ago");
  });

  it("only lets queued and waiting tasks be cancelled", () => {
    expect(canCancel("queued")).toBe(true);
    expect(canCancel("waiting")).toBe(true);
    expect(canCancel("running")).toBe(false);
    expect(canCancel("done")).toBe(false);
  });

  it("builds the provisioning line", () => {
    expect(provisionCommand("nx-abcdefghij", "s3cr3t")).toBe("provision nx-abcdefghij s3cr3t");
  });
});
