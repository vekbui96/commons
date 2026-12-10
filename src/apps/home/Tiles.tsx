import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, Select, cx } from "@/ui";
import {
  ago,
  canDo,
  clamp,
  errorText,
  formatTemp,
  hvacLabel,
  refreshWaitSec,
  stepTemp,
  tempStep,
} from "./model";
import type { ActionName, Device, Snapshot } from "./types";

export type Act = (device: Device, action: ActionName, params?: Record<string, number | string>) => void;

export interface TileProps {
  device: Device;
  /** Controls are off (Home Assistant away, or the device unavailable). */
  disabled: boolean;
  busy: boolean;
  error: string | null;
  onDismissError: () => void;
  act: Act;
  temperatureUnit: string | null;
  now: number;
}

/** A tile's frame: name, state line, controls, then the stale and error lines. */
function Frame({
  device,
  stateText,
  busy,
  error,
  onDismissError,
  now,
  children,
}: Pick<TileProps, "device" | "busy" | "error" | "onDismissError" | "now"> & {
  stateText: string;
  children?: ReactNode;
}) {
  const nameId = useId();
  return (
    <article
      className={cx("ui-card", "hm-tile", device.stale && "hm-tile--stale")}
      aria-labelledby={nameId}
      aria-busy={busy || undefined}
      data-device={device.id}
    >
      <div className="hm-tile__head">
        <h3 className="hm-tile__name" id={nameId}>
          {device.name}
        </h3>
        <span className="hm-tile__state">{stateText}</span>
      </div>
      {children}
      {device.stale && (
        <p className="hm-tile__note">
          Last known{device.lastUpdated ? `, updated ${ago(device.lastUpdated, now)}` : ""}
        </p>
      )}
      {error && (
        <div className="hm-tile__error" role="alert">
          <span>{error}</span>
          <button type="button" className="hm-link" onClick={onDismissError}>
            Dismiss
          </button>
        </div>
      )}
    </article>
  );
}

function stateWord(device: Device): string {
  if (!device.available) return "Unavailable";
  switch (device.state) {
    case "on":
      return "On";
    case "off":
      return "Off";
    case "playing":
      return "Playing";
    case "paused":
      return "Paused";
    case "idle":
      return "Idle";
    case "standby":
      return "Standby";
    default:
      return device.state.replace(/_/g, " ");
  }
}

/** An on/off switch named after the device. */
function Power({ device, disabled, act }: Pick<TileProps, "device" | "disabled" | "act">) {
  const on = device.state === "on";
  const can = canDo(device, on ? "turn_off" : "turn_on");
  return (
    <label className="ui-switch hm-power">
      <input
        type="checkbox"
        role="switch"
        className="ui-switch__input"
        aria-label={device.name}
        checked={on}
        disabled={disabled || !can}
        onChange={() => act(device, on ? "turn_off" : "turn_on")}
      />
      <span className="ui-switch__label">{on ? "On" : "Off"}</span>
    </label>
  );
}

/**
 * A 0-100 % slider that sends once, on release (pointer up, key up or leaving it),
 * so dragging doesn't spend the action rate limit.
 */
export function PercentSlider({
  label,
  value,
  min,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <div className="hm-slider">
      <label className="hm-slider__label" htmlFor={id}>
        <span>{label}</span>
        <span className="num">{shown}%</span>
      </label>
      <input
        id={id}
        type="range"
        className="hm-slider__input"
        min={min}
        max={100}
        step={1}
        value={shown}
        aria-valuetext={`${shown}%`}
        disabled={disabled}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </div>
  );
}

export function LightTile(props: TileProps) {
  const { device, disabled, act } = props;
  const brightness = device.attributes.brightness;
  const dimmable = device.attributes.supportsBrightness !== false && canDo(device, "set_brightness");
  return (
    <Frame {...props} stateText={stateWord(device)}>
      <Power device={device} disabled={disabled} act={act} />
      {dimmable && (
        <PercentSlider
          label="Brightness"
          min={1}
          value={
            device.state === "on" && typeof brightness === "number"
              ? clamp(Math.round(brightness), 1, 100)
              : 1
          }
          disabled={disabled}
          onCommit={(v) => act(device, "set_brightness", { brightness: v })}
        />
      )}
    </Frame>
  );
}

export function SwitchTile(props: TileProps) {
  return (
    <Frame {...props} stateText={stateWord(props.device)}>
      <Power device={props.device} disabled={props.disabled} act={props.act} />
    </Frame>
  );
}

/** How long the set point waits after the last tap before it's sent. */
export const SETPOINT_DELAY_MS = 700;

export function ClimateTile(props: TileProps) {
  const { device, disabled, act, temperatureUnit: unit } = props;
  const a = device.attributes;
  const target = a.targetTemperature;
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const shown = draft ?? target;
  const step = tempStep(unit);
  const canSet = canDo(device, "set_temperature") && typeof shown === "number";
  const modes = a.hvacModes ?? [];
  const canMode = canDo(device, "set_hvac_mode") && modes.length > 0;
  const modeId = useId();

  const nudge = (direction: 1 | -1) => {
    if (typeof shown !== "number") return;
    const next = stepTemp(shown, direction, step, a.minTemp, a.maxTemp);
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setDraft(null);
      if (next !== target) act(device, "set_temperature", { temperature: next });
    }, SETPOINT_DELAY_MS);
  };

  return (
    <Frame {...props} stateText={device.available ? hvacLabel(device.state) : "Unavailable"}>
      <div className="hm-climate">
        <div className="hm-climate__now">
          <span className="hm-muted">Now</span>
          <span className="num hm-big">{formatTemp(a.currentTemperature, unit)}</span>
        </div>
        {typeof shown === "number" && (
          <div className="hm-stepper" role="group" aria-label="Set point">
            <button
              type="button"
              className="ui-button ui-button--secondary hm-stepper__btn"
              aria-label="Lower set point"
              disabled={disabled || !canSet || (typeof a.minTemp === "number" && shown <= a.minTemp)}
              onClick={() => nudge(-1)}
            >
              −
            </button>
            <output className="num hm-stepper__value" aria-live="polite">
              {formatTemp(shown, unit)}
            </output>
            <button
              type="button"
              className="ui-button ui-button--secondary hm-stepper__btn"
              aria-label="Raise set point"
              disabled={disabled || !canSet || (typeof a.maxTemp === "number" && shown >= a.maxTemp)}
              onClick={() => nudge(1)}
            >
              +
            </button>
          </div>
        )}
      </div>
      {canMode && (
        <div className="hm-mode">
          <label htmlFor={modeId} className="hm-muted">
            Mode
          </label>
          <Select
            id={modeId}
            value={a.hvacMode ?? device.state}
            disabled={disabled}
            onChange={(e) => act(device, "set_hvac_mode", { mode: e.target.value })}
          >
            {modes.map((m) => (
              <option key={m} value={m}>
                {hvacLabel(m)}
              </option>
            ))}
          </Select>
        </div>
      )}
    </Frame>
  );
}

export function MediaTile(props: TileProps) {
  const { device, disabled, act } = props;
  const a = device.attributes;
  const playing = device.state === "playing";
  const toggle: ActionName = playing ? "pause" : "play";
  return (
    <Frame {...props} stateText={stateWord(device)}>
      {a.mediaTitle && <p className="hm-media__title">{a.mediaTitle}</p>}
      {canDo(device, toggle) && (
        <Button
          variant="secondary"
          className="hm-media__play"
          disabled={disabled}
          onClick={() => act(device, toggle)}
        >
          {playing ? "Pause" : "Play"}
        </Button>
      )}
      {canDo(device, "set_volume") && typeof a.volume === "number" && (
        <PercentSlider
          label={a.muted ? "Volume (muted)" : "Volume"}
          min={0}
          value={clamp(Math.round(a.volume), 0, 100)}
          disabled={disabled}
          onCommit={(v) => act(device, "set_volume", { volume: v })}
        />
      )}
    </Frame>
  );
}

export function SensorTile(props: TileProps) {
  const { device } = props;
  const value =
    device.domain === "binary_sensor"
      ? stateWord(device)
      : `${device.state}${device.attributes.unit ? ` ${device.attributes.unit}` : ""}`;
  return (
    <Frame {...props} stateText={device.available ? "" : "Unavailable"}>
      {device.available && <p className="num hm-big">{value}</p>}
    </Frame>
  );
}

export type LoadSnapshot = (id: string, refresh: boolean) => Promise<{ blob: Blob; takenAt: string | null }>;

/** A still from the camera; tap it for a new one (the server keeps each still 10 s). */
export function CameraTile(props: TileProps & { loadSnapshot: LoadSnapshot }) {
  const { device, loadSnapshot, now } = props;
  const [shot, setShot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);

  const fetchShot = async (refresh: boolean) => {
    setLoading(true);
    setProblem(null);
    try {
      const { blob, takenAt } = await loadSnapshot(device.id, refresh);
      const url = URL.createObjectURL(blob);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;
      setShot({ url, takenAt });
    } catch (err) {
      setProblem(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchShot(false);
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    };
    // One still on mount; later ones only on a tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device.id]);

  const wait = refreshWaitSec(shot?.takenAt ?? null, now);
  const blocked = loading || wait > 0;
  const status = loading
    ? "Getting a new still…"
    : shot?.takenAt
      ? `Taken ${ago(shot.takenAt, now)}${wait > 0 ? `. New still in ${wait} s` : ""}`
      : shot
        ? "Still"
        : "";

  return (
    <Frame
      {...props}
      stateText={stateWord(device)}
      error={props.error ?? problem}
      onDismissError={() => {
        setProblem(null);
        props.onDismissError();
      }}
    >
      <button
        type="button"
        className="hm-camera"
        disabled={blocked}
        aria-label={wait > 0 ? `New still in ${wait} seconds` : "Refresh still"}
        onClick={() => void fetchShot(true)}
      >
        {shot ? (
          <img className="hm-camera__img" src={shot.url} alt={`Still from ${device.name}`} />
        ) : (
          <span className="hm-camera__empty">{loading ? "Loading…" : "No still yet"}</span>
        )}
      </button>
      <p className="hm-muted hm-camera__status" aria-live="polite">
        {status}
      </p>
    </Frame>
  );
}
