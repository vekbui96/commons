import { useCallback, useMemo, useState } from "react";
import { API_BASE } from "@/api/client";
import { Button, Field, NeedsApi, Select } from "@/ui";
import {
  ALL,
  describeMapError,
  formatAge,
  groupsOf,
  isStale,
  mapAgeMs,
  undocumentedCount,
  type ArchitectureMap,
} from "./map";
import { Item, Pill } from "./Item";
import { ReposSection, TasksSection } from "./ListSections";
import { deployedFrom, domIdOf, isListenerTask, reposOf, tasksOf } from "./sections";
import { useArchitecture, useNow } from "./useArchitecture";
import {
  PILL_ORDER,
  SECTION_TITLE,
  ZONE_ORDER,
  ZONES,
  classify,
  groupMap,
  pillCounts,
  type Placed,
  type ZoneId,
} from "./zones";
import "./server-map.css";

function ZoneTag({ zone }: { zone: ZoneId | "unplaced" }) {
  return (
    <span className="sm-tag" data-zone={zone}>
      {zone === "unplaced" ? "Not placed" : ZONES[zone].tag}
    </span>
  );
}

function Freshness({
  map,
  failed,
  loading,
  onRefresh,
}: {
  map: ArchitectureMap;
  failed: boolean;
  loading: boolean;
  onRefresh: () => void;
}) {
  const now = useNow();
  const age = mapAgeMs(map.generatedAt, now);
  const stale = isStale(map.generatedAt, now);
  const counts = pillCounts(map.nodes);
  return (
    <>
      <div className="sm-meta">
        <p className="sm-meta__when">
          <span className="num">{map.host}</span> · Updated{" "}
          <time dateTime={map.generatedAt} title={new Date(map.generatedAt).toLocaleString()}>
            {formatAge(age)}
          </time>
        </p>
        <p className="sm-meta__counts" aria-label="Status counts">
          {PILL_ORDER.filter((s) => counts[s] > 0 || s === "ok").map((s) => (
            <span key={s} className="sm-meta__count">
              <Pill state={s} /> <span className="num">{counts[s]}</span>
            </span>
          ))}
        </p>
        <Button variant="secondary" onClick={onRefresh} disabled={loading} className="sm-meta__refresh">
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
      {stale && (
        <p className="sm-banner" role="status" data-testid="sm-stale">
          <span aria-hidden="true">!</span> This map is {formatAge(age).replace(" ago", "")} old. The hub
          writes it every 15 minutes, so its collector may have stopped.
        </p>
      )}
      {failed && (
        <p className="sm-note" role="status" data-testid="sm-failed">
          The last refresh failed; showing the map from {formatAge(age)}.
        </p>
      )}
    </>
  );
}

function Drift({ map, onSelect }: { map: ArchitectureMap; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const count = undocumentedCount(map);
  if (count === 0) return <span className="sm-note">All documented, no drift.</span>;
  return (
    <div className="sm-drift">
      <button
        type="button"
        className="sm-drift__badge"
        aria-expanded={open}
        aria-controls="sm-drift-list"
        onClick={() => setOpen((o) => !o)}
        data-testid="sm-drift-badge"
      >
        <span aria-hidden="true">!</span> <span className="num">{count}</span> drift
      </button>
      {open && (
        <ul className="sm-drift__list" id="sm-drift-list">
          {map.drift.map((d, i) => (
            <li key={`${d.nodeId ?? "none"}:${i}`}>
              {d.nodeId ? (
                <button type="button" className="sm-drift__item" onClick={() => onSelect(d.nodeId!)}>
                  {d.message}
                </button>
              ) : (
                <span className="sm-drift__item is-plain">{d.message}</span>
              )}
            </li>
          ))}
          {map.nodes
            .filter((n) => !n.documented && !map.drift.some((d) => d.nodeId === n.id))
            .map((n) => (
              <li key={n.id}>
                <button type="button" className="sm-drift__item" onClick={() => onSelect(n.id)}>
                  {n.name} is not in the docs.
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

export function MapView({
  map,
  failed = false,
  loading = false,
  onRefresh = () => {},
}: {
  map: ArchitectureMap;
  failed?: boolean;
  loading?: boolean;
  onRefresh?: () => void;
}) {
  const [group, setGroup] = useState(ALL);
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());

  const placements = useMemo(() => classify(map), [map]);
  const groups = useMemo(() => groupsOf(map), [map]);
  const visible = useMemo(
    () => (group === ALL ? map.nodes : map.nodes.filter((n) => n.group === group)),
    [map, group],
  );
  const grouped = useMemo(
    () =>
      groupMap(
        visible.filter((n) => n.kind !== "repo" && (n.kind !== "task" || isListenerTask(map, n))),
        placements,
      ),
    [map, visible, placements],
  );
  const repos = useMemo(() => reposOf(map, visible), [map, visible]);
  const tasks = useMemo(() => tasksOf(visible), [visible]);
  const failedSources = map.sources.filter((s) => !s.ok);
  const funnels = grouped.zones.public.find((s) => s.section === "edge")?.items.length ?? 0;

  const toggle = useCallback((id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /** Opens a card (clearing a filter that hides it), then scrolls to and focuses it. */
  const jump = useCallback(
    (id: string) => {
      const node = map.nodes.find((n) => n.id === id);
      if (!node) return;
      if (group !== ALL && node.group !== group) setGroup(ALL);
      const domId = domIdOf(node);
      setOpenIds((prev) => new Set(prev).add(domId));
      requestAnimationFrame(() => {
        const el = document.getElementById(domId);
        el?.scrollIntoView?.({ block: "center", behavior: "smooth" });
        el?.querySelector<HTMLButtonElement>(".sm-item__toggle")?.focus({ preventScroll: true });
      });
    },
    [map, group],
  );

  const common = { map, drift: map.drift, onToggle: toggle, onJump: jump };

  const renderItems = (items: Placed[], zone: string, level: 3 | 4 | 5) =>
    items.map(({ node, placement }) => {
      const domId = `sm-item-${node.id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
      const from = deployedFrom(map, node.id);
      return (
        <Item
          key={node.id}
          {...common}
          node={node}
          placement={placement}
          zone={zone}
          level={level}
          domId={domId}
          open={openIds.has(domId)}
          extra={
            from.length > 0 ? (
              <p className="sm-item__from">Deployed from {from.map((n) => n.name).join(", ")}</p>
            ) : undefined
          }
        />
      );
    });

  return (
    <div className="sm">
      <Freshness map={map} failed={failed} loading={loading} onRefresh={onRefresh} />

      <div className="sm-toolbar">
        {groups.length > 0 && (
          <Field label="Project">
            <Select value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value={ALL}>All projects</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Drift map={map} onSelect={jump} />
      </div>

      <dl className="sm-legend" aria-label="Zones">
        {ZONE_ORDER.map((zone) => (
          <div key={zone} className="sm-legend__item" data-zone={zone}>
            <dt>
              <span className="sm-legend__mark" aria-hidden="true" />
              {ZONES[zone].name}
            </dt>
            <dd>
              <span className="sm-legend__who">{ZONES[zone].who}</span> For {lowerFirst(ZONES[zone].why)}{" "}
              {ZONES[zone].principle}
              <span className="sm-legend__rule">Placed here: {lowerFirst(ZONES[zone].rule)}</span>
            </dd>
          </div>
        ))}
      </dl>

      {grouped.web.length > 0 && (
        <section className="sm-frame" aria-labelledby="sm-web">
          <h2 id="sm-web" className="sm-frame__title">
            On the internet <ZoneTag zone="public" />
          </h2>
          <ul className="sm-items">{renderItems(grouped.web, "public", 3)}</ul>
        </section>
      )}

      <div className="sm-link" aria-hidden="true">
        <span className="sm-link__label">
          ↓ Secure tunnel (Tailscale Funnel)
          {funnels > 0 ? ` · ${funnels} public ${funnels === 1 ? "route" : "routes"}` : ""} ↓
        </span>
      </div>

      <section className="sm-frame sm-frame--server" aria-labelledby="sm-server">
        <h2 id="sm-server" className="sm-frame__title">
          Home server <span className="sm-frame__host num">{map.host}</span>
        </h2>
        <p className="sm-frame__note">
          One PC at home: what runs, what listens and what it keeps, grouped by who can reach it. Tap a part
          for its details and checks. Repos and scheduled tasks are listed below.
        </p>
        <div className="sm-groups">
          {ZONE_ORDER.map((zone) => {
            const sections = grouped.zones[zone];
            return (
              <section key={zone} className="sm-group" aria-labelledby={`sm-group-${zone}`} data-zone={zone}>
                <h3 id={`sm-group-${zone}`} className="sm-group__title">
                  {ZONES[zone].name} <ZoneTag zone={zone} />
                </h3>
                {sections.length === 0 && (
                  <p className="sm-note">Nothing here{group !== ALL ? " for this project" : ""}.</p>
                )}
                {sections.map(({ section, items }) => (
                  <div key={section} className="sm-section">
                    <h4 className="sm-section__title">
                      {SECTION_TITLE[section]} <span className="num">{items.length}</span>
                    </h4>
                    <ul className="sm-items">{renderItems(items, zone, 5)}</ul>
                  </div>
                ))}
              </section>
            );
          })}
          {grouped.unplaced.length > 0 && (
            <section
              className="sm-group"
              aria-labelledby="sm-group-unplaced"
              data-zone="unplaced"
              data-testid="sm-unplaced"
            >
              <h3 id="sm-group-unplaced" className="sm-group__title">
                Couldn't place <ZoneTag zone="unplaced" />
              </h3>
              <p className="sm-note">
                The data doesn't say which zone these belong to. Each shows why; fix the hub's registry or the
                service's bind address.
              </p>
              <ul className="sm-items">{renderItems(grouped.unplaced, "unplaced", 4)}</ul>
            </section>
          )}
        </div>
      </section>

      <ReposSection repos={repos} openIds={openIds} {...common} />
      <TasksSection groups={tasks} openIds={openIds} {...common} />

      {failedSources.length > 0 && (
        <p className="sm-note" data-testid="sm-sources">
          Couldn't read{" "}
          {failedSources.map((s, i) => (
            <span key={s.name}>
              {i > 0 && ", "}
              {s.name}
              {s.error ? ` (${s.error})` : ""}
            </span>
          ))}
          ; those parts may be out of date.
        </p>
      )}
      <p className="sm-footer">
        Live from the ops hub (written every 15 minutes, fetched again every minute while this is open).
      </p>
    </div>
  );
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function Loader() {
  const { map, error, loading, refresh } = useArchitecture();
  if (map) return <MapView map={map} failed={error !== null} loading={loading} onRefresh={refresh} />;
  if (error !== null) {
    return (
      <div className="sm-empty" role="status" data-testid="sm-error">
        <p>{describeMapError(error)}</p>
        <Button variant="secondary" onClick={refresh} disabled={loading}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <p className="loading" role="status">
      Loading the map…
    </p>
  );
}

export default function ServerMapApp() {
  return (
    <NeedsApi base={API_BASE}>
      <Loader />
    </NeedsApi>
  );
}
