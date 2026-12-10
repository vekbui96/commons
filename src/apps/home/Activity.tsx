import { useCallback, useEffect, useState } from "react";
import { Button } from "@/ui";
import type { HomeApi } from "./api";
import { actionLabel, clock, errorText } from "./model";
import type { AuditEntry, Device } from "./types";

type Load =
  { state: "loading" } | { state: "ready"; entries: AuditEntry[] } | { state: "error"; error: unknown };

/** The last 50 actions from GET /audit, allowed or refused, newest first. */
export function Activity({ api, devices, now }: { api: HomeApi; devices: Device[]; now: number }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const fetchEntries = useCallback(() => {
    let live = true;
    setLoad({ state: "loading" });
    api.audit(50).then(
      (r) => live && setLoad({ state: "ready", entries: r.entries }),
      (error: unknown) => live && setLoad({ state: "error", error }),
    );
    return () => {
      live = false;
    };
  }, [api]);
  useEffect(fetchEntries, [fetchEntries]);

  const names = new Map(devices.map((d) => [d.id, d.name]));

  return (
    <section className="hm-activity" aria-labelledby="hm-activity-title">
      <div className="hm-activity__head">
        <h2 className="hm-room__title" id="hm-activity-title">
          Recent activity
        </h2>
        <Button variant="secondary" onClick={fetchEntries} disabled={load.state === "loading"}>
          Refresh
        </Button>
      </div>
      {load.state === "loading" && (
        <p className="hm-muted" role="status">
          Loading…
        </p>
      )}
      {load.state === "error" && (
        <div className="ui-notice ui-notice--warn" role="alert">
          <p className="ui-notice__title">Activity can't be shown</p>
          <p className="ui-notice__text">{errorText(load.error)}</p>
        </div>
      )}
      {load.state === "ready" &&
        (load.entries.length === 0 ? (
          <p className="hm-muted">Nothing yet. Every switch, dim and set point you send shows up here.</p>
        ) : (
          <ul className="ui-list ui-list--ruled hm-activity__list" aria-label="Recent activity">
            {load.entries.map((e) => (
              <li key={e.id} className="ui-listrow hm-activity__row">
                <span className="num hm-muted hm-activity__time">{clock(e.at, now)}</span>
                <span className="hm-activity__what">
                  <span className="hm-activity__device">{names.get(e.deviceId) ?? e.deviceId}</span>
                  <span>{actionLabel(e.action, e.params)}</span>
                </span>
                {e.result === "ok" ? (
                  <span className="ui-badge ui-badge--sm ui-badge--ok">OK</span>
                ) : (
                  <span className="ui-badge ui-badge--sm ui-badge--danger" title={e.result}>
                    {e.result.replace(/_/g, " ")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
