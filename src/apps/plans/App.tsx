import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { API_BASE } from "@/api/client";
import { Button, NeedsApi } from "@/ui";
import { makeApi, type PlansApi } from "./api";
import { HowItWorks } from "./HowItWorks";
import { errorText, isStatusFilter } from "./model";
import { DocView, PlanView } from "./PlanPage";
import { PlansBoard } from "./PlansBoard";
import "./plans.css";

type What = "plans" | "plan" | "doc" | "map";
type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error"; error: unknown };

function useFetch<T>(fetcher: () => Promise<T>, key: string): [Load<T>, () => void] {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setLoad({ state: "loading" });
    fetcher().then(
      (data) => live && setLoad({ state: "ready", data }),
      (error: unknown) => live && setLoad({ state: "error", error }),
    );
    return () => {
      live = false;
    };
    // The fetcher is rebuilt every render; `key` says when it asks for something new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);
  return [load, () => setTick((t) => t + 1)];
}

/** Never a blank page: loading, or the error in plain words with Try again. */
function Status({ load, what, onRetry }: { load: Load<unknown>; what: What; onRetry: () => void }) {
  if (load.state === "loading")
    return (
      <p className="pl-muted" role="status">
        Loading…
      </p>
    );
  if (load.state === "error")
    return (
      <div className="ui-notice ui-notice--warn" role="alert">
        <p className="ui-notice__title">
          {what === "map"
            ? "The map can't be shown"
            : what === "plans"
              ? "Plans can't be shown"
              : "This can't be shown"}
        </p>
        <p className="ui-notice__text">{errorText(load.error, what)}</p>
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  return null;
}

function Board({ api }: { api: PlansApi }) {
  const [params, setParams] = useSearchParams();
  const [load, retry] = useFetch(() => api.plans(), "plans");
  const raw = params.get("status");
  const filter = isStatusFilter(raw) ? raw : "all";
  if (load.state !== "ready") return <Status load={load} what="plans" onRetry={retry} />;
  return (
    <PlansBoard
      plans={load.data.plans}
      statuses={load.data.statuses}
      filter={filter}
      onFilter={(f) => setParams(f === "all" ? {} : { status: f })}
    />
  );
}

function Plan({ api, slug }: { api: PlansApi; slug: string }) {
  const [load, retry] = useFetch(() => api.plan(slug), `plan:${slug}`);
  if (load.state !== "ready") return <Status load={load} what="plan" onRetry={retry} />;
  return <PlanView plan={load.data.plan} markdown={load.data.markdown} docs={load.data.docs} />;
}

function Doc({ api, path }: { api: PlansApi; path: string }) {
  const [load, retry] = useFetch(() => api.doc(path), `doc:${path}`);
  if (load.state !== "ready") return <Status load={load} what="doc" onRetry={retry} />;
  return <DocView path={load.data.path} title={load.data.title} markdown={load.data.markdown} />;
}

function MapView({ api }: { api: PlansApi }) {
  const [load, retry] = useFetch(() => api.map(), "map");
  if (load.state !== "ready") return <Status load={load} what="map" onRetry={retry} />;
  return <HowItWorks map={load.data} />;
}

export interface PlansProps {
  api: PlansApi;
}

/** Screens by `?plan=<slug>`, `?doc=<path>`, `?view=map` (and `?status=` on the board) after `#/apps/plans`. */
export function Plans({ api }: PlansProps) {
  const [params, setParams] = useSearchParams();
  const plan = params.get("plan");
  const doc = params.get("doc");
  const map = params.get("view") === "map";

  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, [plan, doc]);

  return (
    <div className="pl">
      {plan || doc ? (
        <Link className="pl-back" to={{ search: "" }}>
          ← All plans
        </Link>
      ) : (
        <div className="ui-segmented pl-views" role="group" aria-label="View">
          <button
            type="button"
            className="ui-segmented__option"
            aria-pressed={!map}
            onClick={() => setParams({})}
          >
            Plans
          </button>
          <button
            type="button"
            className="ui-segmented__option"
            aria-pressed={map}
            onClick={() => setParams({ view: "map" })}
          >
            How it works
          </button>
        </div>
      )}
      {plan ? (
        <Plan key={plan} api={api} slug={plan} />
      ) : doc ? (
        <Doc key={doc} api={api} path={doc} />
      ) : map ? (
        <MapView api={api} />
      ) : (
        <Board api={api} />
      )}
    </div>
  );
}

export default function PlansApp() {
  const api = useMemo(() => makeApi(API_BASE), []);
  return (
    <NeedsApi base={API_BASE}>
      <Plans api={api} />
    </NeedsApi>
  );
}
