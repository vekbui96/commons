import type { ReactNode } from "react";
import { connectionsOf, safeLinks, type ArchitectureMap, type DriftItem, type MapNode } from "./map";
import { deployedFrom, domIdOf, touchedBy } from "./sections";
import {
  PILL_META,
  checksOf,
  factsOf,
  listenLabel,
  listenOf,
  pillState,
  routesOf,
  talksTo,
  type Placement,
  type PillState,
} from "./zones";

export function Pill({ state, word }: { state: PillState; word?: string }) {
  const meta = PILL_META[state];
  return (
    <span className={`sm-pill is-${state}`}>
      <span aria-hidden="true">{meta.symbol}</span> {word ?? meta.word}
    </span>
  );
}

/** A button that jumps to another card. */
export function JumpList({
  label,
  nodes,
  onJump,
}: {
  label: string;
  nodes: readonly { node: MapNode; how?: string }[];
  onJump: (id: string) => void;
}) {
  if (nodes.length === 0) return null;
  return (
    <div className="sm-jumps">
      <span className="sm-jumps__label">{label}</span>
      <ul aria-label={label}>
        {nodes.map(({ node, how }, i) => (
          <li key={`${node.id}:${how ?? ""}`}>
            {/* Say how only when it changes: "backs-up A, B, C". */}
            {how && how !== nodes[i - 1]?.how && <span className="sm-jump__how">{how} </span>}
            <button type="button" className="sm-jump" onClick={() => onJump(node.id)}>
              {node.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface ItemProps {
  map: ArchitectureMap;
  node: MapNode;
  placement?: Placement;
  zone: string;
  level: 3 | 4 | 5;
  /** Element id; defaults to the node's card id. */
  domId?: string;
  /** Replaces the state pill (repos show sync, tasks their last result). */
  pill?: { state: PillState; word: string };
  /** Shown under the name, before the description. */
  extra?: ReactNode;
  open: boolean;
  drift: readonly DriftItem[];
  onToggle: (id: string) => void;
  onJump: (id: string) => void;
}

/** One part of the map: name, state pill, port and bind, "→ talks to"; details on tap. */
export function Item({
  map,
  node,
  placement,
  zone,
  level,
  domId = domIdOf(node),
  pill,
  extra,
  open,
  drift,
  onToggle,
  onJump,
}: ItemProps) {
  const Heading = `h${level}` as "h3" | "h4" | "h5";
  const state = pill?.state ?? pillState(node);
  const listen = listenOf(node);
  const targets = node.kind === "repo" || node.kind === "task" ? [] : talksTo(map, node.id);
  const moreId = `${domId}-more`;

  return (
    <li
      className={`sm-item${node.documented ? "" : " is-undocumented"}`}
      data-zone={zone}
      data-state={state}
      id={domId}
      data-testid="sm-item"
    >
      <Heading className="sm-item__head">
        <button
          type="button"
          className="sm-item__toggle"
          aria-expanded={open}
          aria-controls={moreId}
          onClick={() => onToggle(domId)}
        >
          <span className="sm-item__name">{node.name}</span>
          <Pill state={state} word={pill?.word} />
        </button>
      </Heading>
      {!pill ? (
        <p className="sm-item__where">
          <span>{node.kind}</span>
          {listen && (
            <>
              {" · "}
              <span className="num">{listenLabel(listen)}</span>
            </>
          )}
          {!node.documented && <span className="sm-item__undoc">Not in docs</span>}
        </p>
      ) : (
        !node.documented && (
          <p className="sm-item__where">
            <span className="sm-item__undoc">Not in docs</span>
          </p>
        )
      )}
      {extra}
      {node.description && <p className="sm-item__note">{node.description}</p>}
      {placement?.where === "unplaced" && <p className="sm-item__reason">{placement.reason}</p>}
      {targets.length > 0 && (
        <p className="sm-item__reaches">
          <span aria-hidden="true">→ </span>
          <span className="visually-hidden">Talks to: </span>
          {targets.map((t) => t.name).join(", ")}
        </p>
      )}
      {open && (
        <ItemDetails map={map} node={node} placement={placement} drift={drift} id={moreId} onJump={onJump} />
      )}
    </li>
  );
}

function ItemDetails({
  map,
  node,
  placement,
  drift,
  id,
  onJump,
}: {
  map: ArchitectureMap;
  node: MapNode;
  placement?: Placement;
  drift: readonly DriftItem[];
  id: string;
  onJump: (id: string) => void;
}) {
  const routes = routesOf(node);
  const checks = checksOf(node);
  const facts = factsOf(node);
  const links = safeLinks(node.links);
  const connections = connectionsOf(map, node.id);
  const mine = drift.filter((d) => d.nodeId === node.id);
  const onHost = node.kind !== "repo" && node.kind !== "task";
  const from = onHost ? deployedFrom(map, node.id) : [];
  const touched = onHost ? touchedBy(map, node.id) : [];

  return (
    <div className="sm-more" id={id}>
      {node.statusDetail && <p className="sm-more__status">{node.statusDetail}</p>}
      {mine.length > 0 && (
        <ul className="sm-more__drift" aria-label="Drift">
          {mine.map((d, i) => (
            <li key={i}>
              <span aria-hidden="true">! </span>
              {d.message}
            </li>
          ))}
        </ul>
      )}
      {!node.documented && <p className="sm-more__muted">Not in the docs yet (CLAUDE.md or the registry).</p>}
      {placement && placement.where !== "unplaced" && (
        <p className="sm-more__muted">
          <strong>Why here:</strong> {placement.reason}
        </p>
      )}

      {routes.length > 0 && (
        <ul className="sm-more__routes" aria-label="Routes">
          {routes.map((r) => (
            <li key={r.path}>
              <span className="num">{r.path}</span> <span aria-hidden="true">→</span>
              <span className="visually-hidden">goes to</span> <span className="num">{r.target}</span>
            </li>
          ))}
        </ul>
      )}

      {checks.length > 0 && (
        <ul className="sm-more__checks" aria-label="Hub checks">
          {checks.map((c) => (
            <li key={c.name} className={c.ok ? "is-ok" : "is-down"}>
              <span aria-hidden="true">{c.ok ? "✓" : "✕"}</span> <span className="num">{c.name}</span>{" "}
              {c.ok ? "ok" : c.word || "failing"}
            </li>
          ))}
        </ul>
      )}

      {facts.length > 0 && (
        <dl className="sm-facts">
          {facts.map(([key, value]) => (
            <div key={key} className="sm-facts__row">
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {links.length > 0 && (
        <ul className="sm-links">
          {links.map((link) => (
            <li key={link.url}>
              <a href={link.url} target="_blank" rel="noopener noreferrer">
                {link.label} <span aria-hidden="true">↗</span>
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <JumpList label="Deployed from" nodes={from.map((n) => ({ node: n }))} onJump={onJump} />
      <JumpList label="Touched by" nodes={touched.map((n) => ({ node: n }))} onJump={onJump} />

      {connections.length > 0 && (
        <ul className="sm-conns" aria-label="Connected">
          {connections.map(({ edge, node: other, direction }) => (
            <li key={`${direction}:${other.id}:${edge.kind}:${edge.label ?? ""}`}>
              <button type="button" className="sm-conn" onClick={() => onJump(other.id)}>
                <span className="sm-conn__how">
                  {direction === "out" ? `${edge.label ?? edge.kind} →` : `← ${edge.label ?? edge.kind}`}
                </span>
                <span className="sm-conn__name">{other.name}</span>
                <Pill state={pillState(other)} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
