import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Home } from "./App";
import { createFakeHome, liveHub, sampleDevices, type FakeOptions } from "./fakeHome";

function setup(options: FakeOptions = {}, path = "/apps/home") {
  const fake = createFakeHome(options);
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Home api={fake.api} />
    </MemoryRouter>,
  );
  return { ...fake, user };
}

const tile = (name: string) => screen.getByRole("article", { name });

beforeEach(() => {
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:still"), revokeObjectURL: vi.fn() }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("devices", () => {
  it("groups tiles by room, with a 'No room' group, and goes live from the stream", async () => {
    setup();
    expect(await screen.findByRole("heading", { name: "Living room", level: 2 })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Living room",
      "Hallway",
      "Outside",
      "No room",
    ]);
    expect(within(tile("Living room lamp")).getByRole("switch", { name: "Living room lamp" })).toBeChecked();
    expect(await screen.findByText("Live")).toBeInTheDocument();
    expect(within(tile("Spare plug")).getByText("Unavailable")).toBeInTheDocument();
    expect(within(tile("Spare plug")).getByRole("switch")).toBeDisabled();
  });

  it("toggles a switch optimistically and sends the action", async () => {
    const { user, calls } = setup();
    const plug = await screen.findByRole("switch", { name: "Living room fan plug" });
    await user.click(plug);
    expect(plug).toBeChecked();
    expect(calls).toEqual([{ id: "switch.living_room_fan", action: "turn_on" }]);
  });

  it("rolls back and says why when the action fails (rate limited, with Retry-After)", async () => {
    const { user } = setup({ actionError: { status: 429, code: "rate_limited", retryAfterSec: 20 } });
    const lamp = await screen.findByRole("switch", { name: "Living room lamp" });
    await user.click(lamp);
    expect(await within(tile("Living room lamp")).findByRole("alert")).toHaveTextContent("Try again in 20 s");
    expect(lamp).toBeChecked();
    await user.click(within(tile("Living room lamp")).getByRole("button", { name: "Dismiss" }));
    expect(within(tile("Living room lamp")).queryByRole("alert")).toBeNull();
  });

  it.each([
    [{ status: 403, code: "action_not_allowed" }, /isn't allowed/],
    [{ status: 502, code: "ha_rejected", body: { haStatus: 500 } }, /refused it \(HTTP 500\)/],
    [{ status: 404, code: "device_unknown" }, /doesn't know this device/],
  ])("shows %o as a visible message", async (actionError, text) => {
    const { user } = setup({ actionError });
    await user.click(await screen.findByRole("switch", { name: "Living room fan plug" }));
    expect(await within(tile("Living room fan plug")).findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("switch", { name: "Living room fan plug" })).not.toBeChecked();
  });

  it("sends brightness once, on release", async () => {
    const { calls } = setup();
    await screen.findByText("Live");
    const slider = within(tile("Living room lamp")).getByRole("slider", { name: /Brightness/ });
    fireEvent.change(slider, { target: { value: "40" } });
    fireEvent.change(slider, { target: { value: "45" } });
    expect(calls).toHaveLength(0);
    await act(async () => {
      fireEvent.pointerUp(slider);
    });
    expect(calls).toEqual([
      { id: "light.living_room_lamp", action: "set_brightness", params: { brightness: 45 } },
    ]);
    expect(slider).toHaveAttribute("aria-valuetext", "45%");
  });

  it("has no brightness slider for an on/off-only light", async () => {
    setup();
    await screen.findByText("Live");
    expect(within(tile("Hallway ceiling")).queryByRole("slider")).toBeNull();
  });

  it("steps the set point and sends it after the taps stop; changes the mode", async () => {
    const { user, calls } = setup();
    await screen.findByText("Live");
    const t = tile("Hallway thermostat");
    expect(within(t).getByText("19.5°C")).toBeInTheDocument();
    await user.click(within(t).getByRole("button", { name: "Raise set point" }));
    await user.click(within(t).getByRole("button", { name: "Raise set point" }));
    expect(within(t).getByText("22°C")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    await waitFor(() =>
      expect(calls).toEqual([
        { id: "climate.hallway_thermostat", action: "set_temperature", params: { temperature: 22 } },
      ]),
    );
    await user.selectOptions(within(t).getByRole("combobox", { name: "Mode" }), "cool");
    expect(calls.at(-1)).toEqual({
      id: "climate.hallway_thermostat",
      action: "set_hvac_mode",
      params: { mode: "cool" },
    });
  });

  it("pauses the speaker and sets its volume", async () => {
    const { user, calls } = setup();
    await screen.findByText("Live");
    const m = tile("Living room speaker");
    expect(within(m).getByText("Rainy afternoon mix")).toBeInTheDocument();
    await user.click(within(m).getByRole("button", { name: "Pause" }));
    expect(within(m).getByRole("button", { name: "Play" })).toBeInTheDocument();
    const volume = within(m).getByRole("slider", { name: /Volume/ });
    fireEvent.change(volume, { target: { value: "20" } });
    await act(async () => {
      fireEvent.keyUp(volume, { key: "ArrowLeft" });
    });
    expect(calls).toEqual([
      { id: "media_player.living_room_speaker", action: "pause" },
      { id: "media_player.living_room_speaker", action: "set_volume", params: { volume: 20 } },
    ]);
  });
});

describe("hub states", () => {
  it("says Home Assistant isn't connected yet (503 hub_not_configured), with no stream", async () => {
    const { streams } = setup({ mode: "not_configured" });
    expect(await screen.findByText("Home Assistant isn't connected yet")).toBeInTheDocument();
    expect(streams).toHaveLength(0);
  });

  it("marks every tile last-known and turns the controls off while HA is unreachable", async () => {
    setup({ mode: "unreachable" });
    expect(await screen.findByText("Home Assistant isn't answering")).toBeInTheDocument();
    expect(within(tile("Living room lamp")).getByText(/Last known/)).toBeInTheDocument();
    expect(within(tile("Living room lamp")).getByRole("switch")).toBeDisabled();
    expect(within(tile("Living room lamp")).getByRole("slider")).toBeDisabled();
    expect(
      within(tile("Hallway thermostat")).getByRole("button", { name: "Raise set point" }),
    ).toBeDisabled();
  });

  it("explains an auth failure", async () => {
    setup({ mode: "auth_failed" });
    expect(await screen.findByText("Home Assistant refused the server's token")).toBeInTheDocument();
  });

  it("follows live hub and device events", async () => {
    const { streams } = setup();
    await screen.findByText("Live");
    const s = streams[0]!;
    act(() => s.emit("device", { device: { ...sampleDevices()[0]!, state: "off" } }));
    expect(screen.getByRole("switch", { name: "Living room lamp" })).not.toBeChecked();
    act(() => s.emit("hub", { hub: { ...liveHub, reachable: false, error: "hub_unreachable" } }));
    expect(screen.getByText("Home Assistant isn't answering")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Living room lamp" })).toBeDisabled();
    act(() => s.emit("hub", { hub: liveHub }));
    expect(screen.getByRole("switch", { name: "Living room lamp" })).toBeEnabled();
    act(() => s.emit("removed", { id: "switch.spare_plug" }));
    expect(screen.queryByRole("article", { name: "Spare plug" })).toBeNull();
  });

  it("says so when live updates stop, and reconnects", async () => {
    const { streams } = setup();
    await screen.findByText("Live");
    vi.useFakeTimers();
    act(() => streams[0]!.fail());
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/Live updates stopped/)).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(streams).toHaveLength(2);
  });

  it("reloads the devices when a live message can't be read, and says so", async () => {
    const { streams } = setup();
    await screen.findByText("Live");
    act(() => streams[0]!.emit("device", "{broken"));
    expect(await screen.findByText(/couldn't be read/)).toBeInTheDocument();
  });
});

describe("cameras", () => {
  it("shows a still and holds refresh for 10 s", async () => {
    setup();
    const cam = await screen.findByRole("article", { name: "Front porch camera" });
    expect(
      await within(cam).findByRole("img", { name: "Still from Front porch camera" }),
    ).toBeInTheDocument();
    const refresh = within(cam).getByRole("button", { name: /New still in \d+ seconds/ });
    expect(refresh).toBeDisabled();
  });

  it("shows a snapshot error in the tile", async () => {
    setup({ snapshotError: { status: 503, code: "hub_unreachable" } });
    const cam = await screen.findByRole("article", { name: "Front porch camera" });
    expect(await within(cam).findByRole("alert")).toHaveTextContent("Home Assistant isn't answering");
    expect(within(cam).getByRole("button", { name: "Refresh still" })).toBeEnabled();
  });
});

describe("recent activity", () => {
  it("lists the audit log with device names and results", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Recent activity" }));
    const list = await screen.findByRole("list", { name: "Recent activity" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Living room lamp");
    expect(rows[0]).toHaveTextContent("Brightness 80%");
    expect(rows[0]).toHaveTextContent("OK");
    expect(rows[1]).toHaveTextContent("invalid params");
  });
});

describe("accessibility", () => {
  it("names every control and labels every tile", async () => {
    setup();
    await screen.findByText("Live");
    for (const role of ["button", "switch", "slider", "combobox"] as const) {
      for (const el of screen.getAllByRole(role)) expect(el).toHaveAccessibleName();
    }
    for (const a of screen.getAllByRole("article")) expect(a).toHaveAccessibleName();
    // The view switch says which view is on.
    expect(screen.getByRole("button", { name: "Devices" })).toHaveAttribute("aria-pressed", "true");
  });
});
