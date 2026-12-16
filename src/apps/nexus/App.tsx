import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { API_BASE } from "@/api/client";
import { Button, NeedsApi, Toast, useToast } from "@/ui";
import { makeApi, type NexusApi } from "./api";
import { Notice } from "./bits";
import { Character } from "./Character";
import { Devices } from "./Devices";
import { History, Logs, Memory, Notes, Tasks } from "./Lists";
import { errorText, healthBanner, isNotDeployed, NOT_DEPLOYED } from "./model";
import type { NexusHealth } from "./types";
import "./nexus.css";

const VIEWS = [
  { id: "devices", label: "Devices" },
  { id: "character", label: "Character" },
  { id: "notes", label: "Notes" },
  { id: "tasks", label: "Tasks" },
  { id: "memory", label: "Memory" },
  { id: "history", label: "History" },
  { id: "logs", label: "Logs" },
] as const;
type View = (typeof VIEWS)[number]["id"];

const isView = (v: string | null): v is View => VIEWS.some((x) => x.id === v);

type Gate =
  | { state: "checking" }
  | { state: "not_deployed" }
  | { state: "error"; error: unknown }
  | { state: "ready"; health: NexusHealth };

function TestNotification({ api }: { api: NexusApi }) {
  const { show, toast } = useToast();
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const { queued } = await api.testNotification();
      show(`Test notification queued for ${queued.length} device${queued.length === 1 ? "" : "s"}`, "ok");
    } catch (err) {
      show(errorText(err), "danger");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button variant="secondary" onClick={() => void send()} disabled={busy}>
        {busy ? "Sending…" : "Send test notification"}
      </Button>
      <Toast {...toast} duration={5000} />
    </>
  );
}

export interface NexusProps {
  api: NexusApi;
  /** The clock for "5 min ago" (tests and stories pin it). */
  now?: number;
}

/** The page: the app's state first (not deployed, disabled, ...), then one view at a time (`?view=`). */
export function Nexus({ api, now: fixedNow }: NexusProps) {
  const [gate, setGate] = useState<Gate>({ state: "checking" });
  const [tick, setTick] = useState(0);
  const [params, setParams] = useSearchParams();
  const raw = params.get("view");
  const view: View = isView(raw) ? raw : "devices";
  const [clock, setClock] = useState(() => Date.now());
  const now = fixedNow ?? clock;

  useEffect(() => {
    if (fixedNow !== undefined) return;
    const t = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [fixedNow]);

  useEffect(() => {
    let live = true;
    setGate({ state: "checking" });
    api.health().then(
      (health) => live && setGate({ state: "ready", health }),
      (error: unknown) =>
        live && setGate(isNotDeployed(error) ? { state: "not_deployed" } : { state: "error", error }),
    );
    return () => {
      live = false;
    };
  }, [api, tick]);
  const retry = useCallback(() => setTick((t) => t + 1), []);

  if (gate.state === "checking")
    return (
      <p className="nx-muted" role="status">
        Checking Nexus…
      </p>
    );
  if (gate.state === "not_deployed")
    return (
      <Notice banner={NOT_DEPLOYED}>
        <Button variant="secondary" onClick={retry}>
          Check again
        </Button>
      </Notice>
    );
  if (gate.state === "error")
    return (
      <Notice banner={{ tone: "warn", title: "Nexus can't be reached", text: errorText(gate.error) }}>
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      </Notice>
    );

  const banner = healthBanner(gate.health);
  const disabled = gate.health.status === "disabled";
  return (
    <div className="nx">
      {banner && <Notice banner={banner} />}
      <div className="nx-bar">
        <TestNotification api={api} />
      </div>
      <div className="ui-tabs" role="tablist" aria-label="Nexus sections">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            id={`nx-tab-${v.id}`}
            aria-selected={view === v.id}
            aria-controls="nx-panel"
            className="ui-chip"
            onClick={() => setParams(v.id === "devices" ? {} : { view: v.id })}
          >
            {v.label}
          </button>
        ))}
      </div>
      <div className="nx-panel" id="nx-panel" role="tabpanel" aria-labelledby={`nx-tab-${view}`}>
        {view === "devices" && <Devices api={api} now={now} disabled={disabled} />}
        {view === "character" && <Character api={api} />}
        {view === "notes" && <Notes api={api} now={now} />}
        {view === "tasks" && <Tasks api={api} now={now} />}
        {view === "memory" && <Memory api={api} now={now} />}
        {view === "history" && <History api={api} now={now} />}
        {view === "logs" && <Logs api={api} now={now} />}
      </div>
    </div>
  );
}

export default function NexusApp() {
  const api = useMemo(() => makeApi(API_BASE), []);
  return (
    <NeedsApi base={API_BASE}>
      <Nexus api={api} />
    </NeedsApi>
  );
}
