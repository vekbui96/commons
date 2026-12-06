import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { Token, Tokens } from "marked";
import { docSearch, lex } from "./lex";
import { ItemContent, Markdown } from "./Markdown";
import { longDate, openQuestions, plainText } from "./model";
import { StatusBadge } from "./PlansBoard";
import type { DocRef, PlanSummary } from "./types";

/** Drops a leading "# Title" that only repeats the page title. */
function withoutTitle(tokens: Token[], title: string): Token[] {
  const first = tokens.findIndex((t) => t.type !== "space");
  const t = tokens[first];
  if (t?.type === "heading" && (t as Tokens.Heading).depth === 1) {
    const text = plainText((t as Tokens.Heading).tokens).trim();
    if (text === title.trim() || text.startsWith(`${title.trim()} `)) return tokens.slice(first + 1);
  }
  return tokens;
}

export interface OpenQuestionsProps {
  items: Tokens.ListItem[];
  path: string;
}

/** The plan's open questions, surfaced at the top. */
export function OpenQuestions({ items, path }: OpenQuestionsProps) {
  if (items.length === 0) return null;
  return (
    <section className="pl-open" aria-labelledby="pl-open-title">
      <h3 id="pl-open-title">
        Open questions <span className="num pl-muted">{items.length}</span>
      </h3>
      <ol>
        {items.map((item, i) => (
          <li key={i}>
            <ItemContent item={item} path={path} />
          </li>
        ))}
      </ol>
    </section>
  );
}

export interface PlanViewProps {
  plan: PlanSummary;
  markdown: string;
  docs: DocRef[];
}

/** A plan: header (status, date, phase), open questions on top, its other docs, then the rendered plan. */
export function PlanView({ plan, markdown, docs }: PlanViewProps) {
  const tokens = useMemo(() => lex(markdown), [markdown]);
  const questions = useMemo(() => openQuestions(tokens), [tokens]);
  const body = useMemo(() => withoutTitle(tokens, plan.title), [tokens, plan.title]);
  return (
    <article className="pl-plan">
      <header className="pl-plan__head">
        <h2>{plan.title}</h2>
        <p className="pl-plan__meta">
          <StatusBadge status={plan.status} />
          {plan.phase && <span>Phase {plan.phase}</span>}
          {plan.date && <span className="num pl-muted">{longDate(plan.date)}</span>}
          {plan.updated && plan.updated !== plan.date && (
            <span className="num pl-muted">updated {longDate(plan.updated)}</span>
          )}
        </p>
      </header>
      <OpenQuestions items={questions} path={plan.path} />
      {docs.length > 0 && (
        <nav className="pl-docs" aria-label="Also in this plan">
          <h3>Also in this plan</h3>
          <ul>
            {docs.map((d) => (
              <li key={d.path}>
                <Link to={{ search: docSearch(d.path) }}>{d.title}</Link>{" "}
                <span className="pl-muted pl-path">{d.path.split("/").pop()}</span>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <Markdown tokens={body} path={plan.path} />
    </article>
  );
}

export interface DocViewProps {
  path: string;
  title: string;
  markdown: string;
}

/** Any other tracked markdown file in the repo (a plan's backend.md, say). */
export function DocView({ path, title, markdown }: DocViewProps) {
  const tokens = useMemo(() => withoutTitle(lex(markdown), title), [markdown, title]);
  const slug = path.includes("/") ? path.split("/")[0]! : null;
  return (
    <article className="pl-plan">
      <header className="pl-plan__head">
        <h2>{title}</h2>
        <p className="pl-plan__meta">
          <span className="pl-muted pl-path">{path}</span>
          {slug && <Link to={{ search: `?plan=${encodeURIComponent(slug)}` }}>Open the plan</Link>}
        </p>
      </header>
      <Markdown tokens={tokens} path={path} />
    </article>
  );
}
