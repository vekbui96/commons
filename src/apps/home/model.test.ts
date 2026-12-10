import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { liveHub, sampleDevices, sampleRooms } from "./fakeHome";
import {
  NO_ROOM,
  actionLabel,
  errorText,
  groupByRoom,
  homeReducer,
  hubBanner,
  optimistic,
  parseStreamEvent,
  refreshWaitSec,
  stepTemp,
  tempStep,
} from "./model";
import type { DevicesBody } from "./types";

const body = (): DevicesBody => ({
  hub: liveHub,
  rooms: sampleRooms,
  devices: sampleDevices(),
  temperatureUnit: "°C",
  updatedAt: null,
});
const lamp = () => sampleDevices()[0]!;

describe("homeReducer", () => {
  it("marks every device stale when the hub goes away, and fresh when it's back", () => {
    const down = homeReducer(body(), {
      type: "hub",
      hub: { ...liveHub, reachable: false, error: "hub_unreachable" },
    });
    expect(down.devices.every((d) => d.stale)).toBe(true);
    const up = homeReducer(down, { type: "hub", hub: liveHub });
    expect(up.devices.some((d) => d.stale)).toBe(false);
  });

  it("upserts and removes devices", () => {
    const changed = homeReducer(body(), { type: "device", device: { ...lamp(), state: "off" } });
    expect(changed.devices.find((d) => d.id === lamp().id)?.state).toBe("off");
    const added = homeReducer(body(), {
      type: "device",
      device: { ...lamp(), id: "light.new_one", name: "A new lamp", roomId: null },
    });
    expect(added.devices).toHaveLength(body().devices.length + 1);
    const removed = homeReducer(body(), { type: "removed", id: lamp().id });
    expect(removed.devices.find((d) => d.id === lamp().id)).toBeUndefined();
  });

  it("rolls an optimistic guess back only while it's still the guess", () => {
    const previous = lamp();
    const guess = optimistic(previous, "turn_off")!;
    const guessed = homeReducer(body(), { type: "optimistic", device: guess });
    const back = homeReducer(guessed, { type: "rollback", optimistic: guess, previous });
    expect(back.devices.find((d) => d.id === previous.id)?.state).toBe("on");
    // A live update replaced the guess: the rollback leaves it alone.
    const newer = homeReducer(guessed, {
      type: "device",
      device: { ...previous, state: "off", lastUpdated: "x" },
    });
    const kept = homeReducer(newer, { type: "rollback", optimistic: guess, previous });
    expect(kept.devices.find((d) => d.id === previous.id)?.lastUpdated).toBe("x");
  });
});

describe("optimistic", () => {
  it("guesses each allowlisted action", () => {
    expect(optimistic(lamp(), "set_brightness", { brightness: 40 })?.attributes.brightness).toBe(40);
    const t = sampleDevices().find((d) => d.domain === "climate")!;
    expect(optimistic(t, "set_temperature", { temperature: 22 })?.attributes.targetTemperature).toBe(22);
    expect(optimistic(t, "set_hvac_mode", { mode: "cool" })?.state).toBe("cool");
    const m = sampleDevices().find((d) => d.domain === "media_player")!;
    expect(optimistic(m, "pause")?.state).toBe("paused");
    expect(optimistic(m, "set_volume", { volume: 10 })?.attributes.volume).toBe(10);
    expect(optimistic(lamp(), "set_brightness", {})).toBeNull();
  });
});

describe("parseStreamEvent", () => {
  it("reads the four events and refuses anything malformed", () => {
    expect(parseStreamEvent("snapshot", JSON.stringify(body()))?.type).toBe("snapshot");
    expect(parseStreamEvent("device", JSON.stringify({ device: lamp() }))?.type).toBe("device");
    expect(parseStreamEvent("removed", JSON.stringify({ id: "light.x" }))).toEqual({
      type: "removed",
      id: "light.x",
    });
    expect(parseStreamEvent("hub", JSON.stringify({ hub: liveHub }))?.type).toBe("hub");
    expect(parseStreamEvent("device", "{not json")).toBeNull();
    expect(parseStreamEvent("device", JSON.stringify({ device: { id: 1 } }))).toBeNull();
    expect(parseStreamEvent("other", "{}")).toBeNull();
  });
});

describe("groupByRoom", () => {
  it("keeps the rooms' order and puts devices without a room in a last 'No room' group", () => {
    const groups = groupByRoom(sampleDevices(), sampleRooms);
    expect(groups.map((g) => g.name)).toEqual(["Living room", "Hallway", "Outside", NO_ROOM]);
    expect(groups.at(-1)?.devices.map((d) => d.name)).toEqual(["Spare plug"]);
  });

  it("puts everything under 'No room' when HA has no areas", () => {
    const groups = groupByRoom(sampleDevices(), []);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.name).toBe(NO_ROOM);
  });
});

describe("wording", () => {
  it("has a banner for each hub state and none when connected", () => {
    expect(hubBanner(liveHub)).toBeNull();
    expect(hubBanner(null)?.tone).toBe("info");
    expect(hubBanner({ ...liveHub, configured: false })?.title).toMatch(/isn't connected yet/);
    const now = Date.parse("2026-12-10T18:10:00.000Z");
    const down = hubBanner(
      { ...liveHub, reachable: false, error: "hub_unreachable", lastSeen: "2026-12-10T18:00:00.000Z" },
      now,
    );
    expect(down?.tone).toBe("warn");
    expect(down?.text).toMatch(/10 min ago/);
    expect(hubBanner({ ...liveHub, reachable: false, error: "hub_auth_failed" })?.title).toMatch(
      /refused the server's token/,
    );
    expect(hubBanner({ ...liveHub, reachable: false, error: "hub_misconfigured" })?.title).toMatch(
      /address is wrong/,
    );
  });

  it("gives every typed error its own visible message", () => {
    const e = (status: number, code: string, retry: number | null = null, extra = {}) =>
      errorText(new ApiError(status, code, "/x", extra, retry));
    expect(e(403, "action_not_allowed")).toMatch(/isn't allowed/);
    expect(e(429, "rate_limited", 12)).toMatch(/Try again in 12 s/);
    expect(e(429, "rate_limited")).toMatch(/in a minute/);
    expect(e(502, "ha_rejected", null, { haStatus: 500 })).toMatch(/refused it \(HTTP 500\)/);
    expect(e(404, "device_unknown")).toMatch(/doesn't know this device/);
    expect(e(400, "invalid_params", null, { detail: "temperature out of range" })).toMatch(
      /temperature out of range/,
    );
    expect(e(500, "boom")).toMatch(/server had a problem/);
    expect(errorText(new TypeError("fetch failed"))).toMatch(/Couldn't reach/);
  });

  it("labels audit entries", () => {
    expect(actionLabel("set_brightness", { brightness: 80 })).toBe("Brightness 80%");
    expect(actionLabel("turn_off", null)).toBe("Turned off");
    expect(actionLabel("set_temperature", { temperature: 21.5 })).toBe("Set point 21.5");
  });
});

describe("numbers", () => {
  it("steps the set point on the unit's grid, within min and max", () => {
    expect(tempStep("°C")).toBe(0.5);
    expect(tempStep("°F")).toBe(1);
    expect(stepTemp(21, 1, 0.5, 10, 30)).toBe(21.5);
    expect(stepTemp(20.3, 1, 0.5, 10, 30)).toBe(20.5);
    expect(stepTemp(20.3, -1, 0.5, 10, 30)).toBe(20);
    expect(stepTemp(30, 1, 0.5, 10, 30)).toBe(30);
    expect(stepTemp(10, -1, 0.5, 10, 30)).toBe(10);
    expect(stepTemp(70, 1, 1, 50, 90)).toBe(71);
  });

  it("waits out the 10 s snapshot refresh", () => {
    const now = Date.parse("2026-12-10T18:00:04.000Z");
    expect(refreshWaitSec("2026-12-10T18:00:00.000Z", now)).toBe(6);
    expect(refreshWaitSec("2026-12-10T17:59:00.000Z", now)).toBe(0);
    expect(refreshWaitSec(null, now)).toBe(0);
  });
});
