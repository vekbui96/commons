import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { createElement } from "react";
import { createFakeHome, sampleDevices } from "./fakeHome";
import {
  CameraTile,
  ClimateTile,
  LightTile,
  MediaTile,
  SensorTile,
  SwitchTile,
  type TileProps,
} from "./Tiles";
import type { Device } from "./types";
import "./home.css";

/** One tile per device type (MADE-UP devices), and the stale, unavailable and error states. */
const inGrid: Decorator = (Story) =>
  createElement("div", { className: "hm", style: { maxWidth: "24rem" } }, createElement(Story));

const byName = (name: string): Device => {
  const d = sampleDevices().find((x) => x.name === name);
  if (!d) throw new Error(`no sample device ${name}`);
  return d;
};

const base = (device: Device): TileProps => ({
  device,
  disabled: !device.available || device.stale,
  busy: false,
  error: null,
  onDismissError: () => {},
  act: () => {},
  temperatureUnit: "°C",
  now: Date.parse("2026-12-10T18:12:00.000Z"),
});

const meta = {
  title: "Apps/Home/Tiles",
  component: LightTile,
  decorators: [inGrid],
  args: base(byName("Living room lamp")),
} satisfies Meta<typeof LightTile>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {};
export const LightOnOffOnly: Story = { args: base(byName("Hallway ceiling")) };
export const LightStale: Story = { args: base({ ...byName("Living room lamp"), stale: true }) };
export const LightError: Story = {
  args: { ...base(byName("Living room lamp")), error: "Too many requests. Try again in 20 s." },
};
export const Switch: Story = {
  render: (args) => <SwitchTile {...args} />,
  args: base(byName("Living room fan plug")),
};
export const SwitchUnavailable: Story = {
  render: (args) => <SwitchTile {...args} />,
  args: base(byName("Spare plug")),
};
export const Thermostat: Story = {
  render: (args) => <ClimateTile {...args} />,
  args: base(byName("Hallway thermostat")),
};
export const Speaker: Story = {
  render: (args) => <MediaTile {...args} />,
  args: base(byName("Living room speaker")),
};
export const Sensor: Story = {
  render: (args) => <SensorTile {...args} />,
  args: base(byName("Garden temperature")),
};
export const Camera: Story = {
  render: (args) => <CameraTile {...args} loadSnapshot={createFakeHome().api.snapshot} />,
  args: { ...base(byName("Front porch camera")), now: Date.now() },
};
export const CameraUnreachable: Story = {
  render: (args) => (
    <CameraTile
      {...args}
      loadSnapshot={createFakeHome({ snapshotError: { status: 503, code: "hub_unreachable" } }).api.snapshot}
    />
  ),
  args: { ...base(byName("Front porch camera")), now: Date.now() },
};
