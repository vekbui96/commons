import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Select } from "@/ui";
import { connectionsOf, edgeForStep, groupNodes, KIND_LABEL, longDate } from "./model";
import type { MapEdge, SystemMap } from "./types";

type Box = { x: number; y: number; w: number; h: number };
type Line = { key: string; from: string; to: string; tone: "all" | "linked" | "done" | "step"; own: boolean };

/** A curved path from one box's edge to another's, leaving the side that faces it. */
function pathBetween(a: Box, b: Box): string {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const dx = bc.x - ac.x;
  const dy = bc.y - ac.y;
  if (Math.abs(dx) > Math.abs(dy)) {
    const s = Math.sign(dx) || 1;
    const p1 = { x: ac.x + (s * a.w) / 2, y: ac.y };
    const p2 = { x: bc.x - (s * b.w) / 2, y: bc.y };
    const mid = (p2.x - p1.x) / 2;
    return `M${p1.x},${p1.y} C${p1.x + mid},${p1.y} ${p2.x - mid},${p2.y} ${p2.x},${p2.y}`;
  }
  const s = Math.sign(dy) || 1;
  const p1 = { x: ac.x, y: ac.y + (s * a.h) / 2 };
  const p2 = { x: bc.x, y: bc.y - (s * b.h) / 2 };
  const mid = (p2.y - p1.y) / 2;
  return `M${p1.x},${p1.y} C${p1.x},${p1.y + mid} ${p2.x},${p2.y - mid} ${p2.x},${p2.y}`;
}

export interface HowItWorksProps {
  map: SystemMap;
  /** Start with this node picked (stories, deep links). */
  initialNode?: string | null;
  initialFlow?: string | null;
}

/**
 * "How it works": the system map. Boxes by group; pick one for what it is, where
 * its code lives, how it deploys, its plan and its connections. A flow lights up
 * its path step by step. Lines are drawn on wide screens; on a phone the boxes,
 * the connection list and the step list carry the same information.
 */
export function HowItWorks({ map, initialNode = null, initialFlow = null }: HowItWorksProps) {
  const groups = useMemo(() => groupNodes(map), [map]);
  const nodes = useMemo(() => new Map(map.nodes.map((n) => [n.id, n])), [map]);
  const groupLabel = useMemo(() => new Map(map.groups.map((g) => [g.id, g.label])), [map]);
  const [selected, setSelected] = useState<string | null>(initialNode);
  const [flowId, setFlowId] = useState<string | null>(initialFlow);
  const [step, setStep] = useState(0);
  const [showAll, setShowAll] = useState(false);

  const canvas = useRef<HTMLDivElement>(null);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const [size, setSize] = useState({ w: 0, h: 0 });

  const measure = useCallback(() => {
    const root = canvas.current;
    if (!root) return;
    const r = root.getBoundingClientRect();
    const next: Record<string, Box> = {};
    refs.current.forEach((el, id) => {
      const b = el.getBoundingClientRect();
      next[id] = { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height };
    });
    setBoxes(next);
    setSize({ w: r.width, h: r.height });
  }, []);

  useLayoutEffect(() => {
    measure();
    const root = canvas.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(root);
    return () => ro.disconnect();
  }, [measure, map]);

  const flow = map.flows.find((f) => f.id === flowId) ?? null;
  const current = flow?.steps[step] ?? null;
  const links = selected ? connectionsOf(map, selected) : [];
  const neighbours = new Set(links.map((l) => l.other));
  const stepNodes = new Set(current ? [current.from, current.to] : []);
  const focused = selected !== null || current !== null;

  const lines: Line[] = [];
  const seen = new Set<string>();
  const add = (e: MapEdge, tone: Line["tone"], own = false) => {
    const key = `${tone}:${e.from}>${e.to}`;
    if (seen.has(key)) return;
    seen.add(key);
    lines.push({ key, from: e.from, to: e.to, tone, own });
  };
  if (showAll) map.edges.forEach((e) => add(e, "all"));
  links.forEach((l) => add(l.edge, "linked"));
  flow?.steps.slice(0, step).forEach((s) => add(s, "done", !edgeForStep(map, s)));
  if (current) add(current, "step", !edgeForStep(map, current));

  const pick = (id: string | null) => {
    setSelected(id);
    if (id) refs.current.get(id)?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  };
  const goStep = (n: number) => {
    if (!flow) return;
    const i = Math.max(0, Math.min(flow.steps.length - 1, n));
    setStep(i);
    const s = flow.steps[i];
    if (s) refs.current.get(s.to)?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  };

  const node = selected ? nodes.get(selected) : undefined;
  const nameOf = (id: string) => nodes.get(id)?.label ?? id;

  return (
    <div className="pl-map">
      <div className="pl-map__controls">
        <div className="ui-field pl-map__flow">
          <label className="ui-field__label" htmlFor="pl-flow">
            Show a flow
          </label>
          <Select
            id="pl-flow"
            value={flowId ?? ""}
            onChange={(e) => {
              setFlowId(e.target.value || null);
              setStep(0);
            }}
          >
            <option value="">None</option>
            {map.flows.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
        </div>
        <label className="pl-map__toggle">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          Show every connection
        </label>
        {map.updated && <p className="pl-muted num">Map updated {longDate(map.updated)}</p>}
      </div>

      {flow && (
        <section className="pl-flow" aria-label={`Flow: ${flow.label}`}>
          {flow.summary && <p>{flow.summary}</p>}
          <ol className="pl-flow__steps">
            {flow.steps.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="pl-flow__step"
                  aria-current={i === step ? "step" : undefined}
                  data-state={i < step ? "done" : i === step ? "current" : "next"}
                  onClick={() => goStep(i)}
                >
                  <span className="num pl-flow__n">{i + 1}</span>
                  <span>
                    <strong>{nameOf(s.from)}</strong> → <strong>{nameOf(s.to)}</strong>
                    {s.label && <span className="pl-muted">: {s.label}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="pl-actions">
            <Button variant="secondary" disabled={step === 0} onClick={() => goStep(step - 1)}>
              Previous step
            </Button>
            <Button
              variant="secondary"
              disabled={step >= flow.steps.length - 1}
              onClick={() => goStep(step + 1)}
            >
              Next step
            </Button>
          </div>
        </section>
      )}

      <div className="pl-map__body">
        <div className="pl-map__canvas" ref={canvas}>
          <svg className="pl-map__lines" width={size.w} height={size.h} aria-hidden="true">
            <defs>
              {(["all", "linked", "done", "step"] as const).map((tone) => (
                <marker
                  key={tone}
                  id={`pl-arrow-${tone}`}
                  className={`pl-arrow pl-arrow--${tone}`}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" />
                </marker>
              ))}
            </defs>
            {lines.map((l) => {
              const a = boxes[l.from];
              const b = boxes[l.to];
              if (!a || !b) return null;
              return (
                <path
                  key={l.key}
                  d={pathBetween(a, b)}
                  className={`pl-line pl-line--${l.tone}${l.own ? " pl-line--own" : ""}`}
                  markerEnd={`url(#pl-arrow-${l.tone})`}
                />
              );
            })}
          </svg>
          {groups.map((g) => (
            <section key={g.id} className="pl-group" aria-labelledby={`pl-group-${g.id}`}>
              <h3 id={`pl-group-${g.id}`}>{g.label}</h3>
              {g.summary && <p className="pl-muted pl-group__summary">{g.summary}</p>}
              <ul className="pl-nodes">
                {g.nodes.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) refs.current.set(n.id, el);
                        else refs.current.delete(n.id);
                      }}
                      className="pl-node"
                      data-kind={n.kind}
                      data-state={
                        selected === n.id
                          ? "selected"
                          : stepNodes.has(n.id)
                            ? "step"
                            : neighbours.has(n.id)
                              ? "linked"
                              : focused
                                ? "dim"
                                : undefined
                      }
                      aria-pressed={selected === n.id}
                      onClick={() => pick(selected === n.id ? null : n.id)}
                    >
                      <span className="pl-node__label">{n.label}</span>
                      <span className="pl-node__kind">{KIND_LABEL[n.kind] ?? n.kind}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="pl-detail" data-open={node ? "true" : "false"} aria-label="Details">
          {node ? (
            <div className="pl-detail__inner">
              <div className="pl-detail__head">
                <h3>{node.label}</h3>
                <button
                  type="button"
                  className="pl-close"
                  onClick={() => setSelected(null)}
                  aria-label="Close details"
                >
                  ×
                </button>
              </div>
              <p className="pl-detail__meta">
                <span className="ui-badge ui-badge--sm">{KIND_LABEL[node.kind] ?? node.kind}</span>
                {node.group && <span className="pl-muted">{groupLabel.get(node.group) ?? node.group}</span>}
              </p>
              {node.summary && <p>{node.summary}</p>}
              <dl className="pl-facts">
                {node.code && (
                  <div>
                    <dt>Code</dt>
                    <dd className="pl-path">{node.code}</dd>
                  </div>
                )}
                {node.deploy && (
                  <div>
                    <dt>Deploy</dt>
                    <dd className="pl-path">{node.deploy}</dd>
                  </div>
                )}
                {node.plan && (
                  <div>
                    <dt>Plan</dt>
                    <dd>
                      <Link to={{ search: `?plan=${encodeURIComponent(node.plan)}` }}>{node.plan}</Link>
                    </dd>
                  </div>
                )}
              </dl>
              {links.length > 0 && (
                <>
                  <h4>Connections</h4>
                  <ul className="pl-links">
                    {links.map((l, i) => (
                      <li key={i}>
                        <button type="button" className="pl-anchor" onClick={() => pick(l.other)}>
                          {l.out ? "→" : "←"} {nameOf(l.other)}
                        </button>
                        {l.edge.label && <span className="pl-muted"> {l.edge.label}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ) : (
            <p className="pl-muted pl-detail__hint">
              Pick a box to see what it is, where its code lives, how it deploys and which plan covers it.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
