import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { API_BASE } from "@/api/client";
import { Button, NeedsApi } from "@/ui";
import { Activity } from "./Activity";
import { makeApi, type HomeApi } from "./api";
import { NOT_CONFIGURED, errorText, groupByRoom, hubBanner, type Banner } from "./model";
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
import { useHome, type HomeState } from "./useHome";
import "./home.css";

function Notice({ banner, children }: { banner: Banner; children?: ReactNode }) {
  return (
    <div className={`ui-notice ui-notice--${banner.tone}`} role={banner.tone === "info" ? "status" : "alert"}>
      <p className="ui-notice__title">{banner.title}</p>
      <p className="ui-notice__text">{banner.text}</p>
      {children}
    </div>
  );
}

/** Re-renders every few seconds so "5 min ago" and camera countdowns stay true. */
function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function Tile({ device, api, home, now }: { device: Device; api: HomeApi; home: HomeState; now: number }) {
  const hubDown = !home.data?.hub.reachable;
  const props: TileProps = {
    device,
    disabled: hubDown || device.stale || !device.available,
    busy: (home.pending[device.id] ?? 0) > 0,
    error: home.errors[device.id] ?? null,
    onDismissError: () => home.dismissError(device.id),
    act: (d, action, params) => void home.act(d, action, params),
    temperatureUnit: home.data?.temperatureUnit ?? null,
    now,
  };
  switch (device.domain) {
    case "light":
      return <LightTile {...props} />;
    case "switch":
      return <SwitchTile {...props} />;
    case "climate":
      return <ClimateTile {...props} />;
    case "media_player":
      return <MediaTile {...props} />;
    case "camera":
      return <CameraTile {...props} loadSnapshot={api.snapshot} />;
    default:
      return <SensorTile {...props} />;
  }
}

function Devices({ api, home, now }: { api: HomeApi; home: HomeState; now: number }) {
  const data = home.data;
  if (!data) return null;
  if (data.devices.length === 0) {
    return (
      <p className="hm-muted">
        {data.hub.reachable
          ? "No devices are listed yet. Add them in Home Assistant, or widen the server's device list."
          : "No last-known state to show yet."}
      </p>
    );
  }
  return (
    <div className="hm-rooms">
      {groupByRoom(data.devices, data.rooms).map((room) => (
        <section key={room.id} className="hm-room" aria-labelledby={`hm-room-${room.id}`}>
          <h2 className="hm-room__title" id={`hm-room-${room.id}`}>
            {room.name}
          </h2>
          <div className="hm-grid">
            {room.devices.map((d) => (
              <Tile key={d.id} device={d} api={api} home={home} now={now} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function StreamLine({ home }: { home: HomeState }) {
  if (home.phase !== "ready" || !home.data?.hub.reachable) return null;
  const text =
    home.streamNote ??
    (home.stream === "live"
      ? "Live"
      : home.stream === "connecting"
        ? "Connecting to live updates…"
        : "Live updates stopped.");
  return (
    <p className="hm-stream" role="status" data-state={home.stream}>
      <span className="hm-stream__dot" aria-hidden="true" />
      {text}
    </p>
  );
}

export interface HomeProps {
  api: HomeApi;
}

/** The page: hub banner, then devices by room, or the activity list (`?view=activity`). */
export function Home({ api }: HomeProps) {
  const home = useHome(api);
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const activity = params.get("view") === "activity";

  if (home.phase === "loading")
    return (
      <p className="hm-muted" role="status">
        Loading devices…
      </p>
    );
  if (home.phase === "not_configured") return <Notice banner={NOT_CONFIGURED} />;
  if (home.phase === "error")
    return (
      <div className="ui-notice ui-notice--warn" role="alert">
        <p className="ui-notice__title">Devices can't be shown</p>
        <p className="ui-notice__text">{errorText(home.loadError)}</p>
        <Button variant="secondary" onClick={home.retry}>
          Try again
        </Button>
      </div>
    );

  const banner = hubBanner(home.data?.hub ?? null, now);
  return (
    <div className="hm">
      <div className="hm-bar">
        <div className="ui-segmented" role="group" aria-label="View">
          <button
            type="button"
            className="ui-segmented__option"
            aria-pressed={!activity}
            onClick={() => setParams({})}
          >
            Devices
          </button>
          <button
            type="button"
            className="ui-segmented__option"
            aria-pressed={activity}
            onClick={() => setParams({ view: "activity" })}
          >
            Recent activity
          </button>
        </div>
        <StreamLine home={home} />
      </div>
      {banner && <Notice banner={banner} />}
      {home.loadError !== null && (
        <div className="ui-notice ui-notice--warn" role="alert">
          <p className="ui-notice__title">Couldn't refresh the devices</p>
          <p className="ui-notice__text">{errorText(home.loadError)} Showing what was last loaded.</p>
        </div>
      )}
      {activity ? (
        <Activity api={api} devices={home.data?.devices ?? []} now={now} />
      ) : (
        <Devices api={api} home={home} now={now} />
      )}
    </div>
  );
}

export default function HomeApp() {
  const api = useMemo(() => makeApi(API_BASE), []);
  return (
    <NeedsApi base={API_BASE}>
      <Home api={api} />
    </NeedsApi>
  );
}
