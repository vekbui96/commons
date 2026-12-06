/**
 * Plan markdown as React elements, built from marked's tokens. Nothing is ever
 * set as HTML: raw HTML in a plan shows as text (`<br>` becomes a line break),
 * so a plan can't run anything. Links between plans stay in the app; Mermaid
 * blocks become diagrams; decision sections are highlighted.
 */
import { Fragment, lazy, Suspense, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Token, Tokens } from "marked";
import { docSearch, planSearch } from "./lex";
import { anchorId, isDecisionHeading, isOpenQuestionsHeading, plainText, resolveLink } from "./model";

const Mermaid = lazy(() => import("./Mermaid").then((m) => ({ default: m.Mermaid })));

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}

interface Ctx {
  path: string;
}

function inline(tokens: Token[] | undefined, ctx: Ctx): ReactNode {
  return tokens?.map((t, i) => <Fragment key={i}>{inlineOne(t, ctx)}</Fragment>);
}

function inlineOne(t: Token, ctx: Ctx): ReactNode {
  switch (t.type) {
    case "text":
    case "escape": {
      const tt = t as Tokens.Text;
      return tt.tokens ? inline(tt.tokens, ctx) : tt.text;
    }
    case "strong":
      return <strong>{inline((t as Tokens.Strong).tokens, ctx)}</strong>;
    case "em":
      return <em>{inline((t as Tokens.Em).tokens, ctx)}</em>;
    case "del":
      return <del>{inline((t as Tokens.Del).tokens, ctx)}</del>;
    case "codespan":
      return <code>{(t as Tokens.Codespan).text}</code>;
    case "br":
      return <br />;
    case "html":
      // Raw HTML is shown as text, never parsed; a line break is the one tag honoured.
      return /^<br\s*\/?>$/i.test((t as Tokens.HTML).text.trim()) ? <br /> : (t as Tokens.HTML).text;
    case "image": {
      const img = t as Tokens.Image;
      return <span className="pl-muted">[image: {img.text || img.href}]</span>;
    }
    case "link":
      return link(t as Tokens.Link, ctx);
    case "checkbox":
      return (
        <input
          type="checkbox"
          className="pl-check"
          checked={(t as Tokens.Checkbox).checked}
          disabled
          aria-label={(t as Tokens.Checkbox).checked ? "Done" : "Not done"}
        />
      );
    default:
      return "raw" in t ? t.raw : null;
  }
}

function link(t: Tokens.Link, ctx: Ctx): ReactNode {
  const children = inline(t.tokens, ctx);
  const target = resolveLink(ctx.path, t.href);
  switch (target.kind) {
    case "external":
      return (
        <a href={target.href} target="_blank" rel="noopener noreferrer">
          {children}
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
      );
    case "plan":
      return <Link to={{ search: planSearch(target.slug) }}>{children}</Link>;
    case "doc":
      return <Link to={{ search: docSearch(target.path) }}>{children}</Link>;
    case "anchor":
      return (
        <button type="button" className="pl-anchor" onClick={() => scrollToId(target.id)}>
          {children}
        </button>
      );
    default:
      return <span className="pl-deadlink">{children}</span>;
  }
}

function block(t: Token, ctx: Ctx, key: number): ReactNode {
  switch (t.type) {
    case "space":
    case "def":
      return null;
    case "heading": {
      const h = t as Tokens.Heading;
      const Tag = `h${Math.min(6, h.depth + 1)}` as "h2";
      return (
        <Tag key={key} id={anchorId(plainText(h.tokens))} data-depth={h.depth}>
          {inline(h.tokens, ctx)}
        </Tag>
      );
    }
    case "paragraph":
      return <p key={key}>{inline((t as Tokens.Paragraph).tokens, ctx)}</p>;
    case "text": {
      const tt = t as Tokens.Text;
      return <p key={key}>{tt.tokens ? inline(tt.tokens, ctx) : tt.text}</p>;
    }
    case "blockquote":
      return <blockquote key={key}>{blocks((t as Tokens.Blockquote).tokens, ctx)}</blockquote>;
    case "hr":
      return <hr key={key} />;
    case "code": {
      const c = t as Tokens.Code;
      if (c.lang?.trim().toLowerCase() === "mermaid")
        return (
          <Suspense
            key={key}
            fallback={
              <p className="pl-muted" role="status">
                Drawing the diagram…
              </p>
            }
          >
            <Mermaid code={c.text} />
          </Suspense>
        );
      return (
        <pre key={key} className="pl-code">
          <code>{c.text}</code>
        </pre>
      );
    }
    case "list": {
      const l = t as Tokens.List;
      const items = l.items.map((item, i) => <li key={i}>{listItem(item, ctx)}</li>);
      return l.ordered ? (
        <ol key={key} start={typeof l.start === "number" ? l.start : undefined}>
          {items}
        </ol>
      ) : (
        <ul key={key}>{items}</ul>
      );
    }
    case "table": {
      const tb = t as Tokens.Table;
      const align = (a: string | null) => (a ? { textAlign: a as "left" | "right" | "center" } : undefined);
      return (
        <div key={key} className="pl-table" tabIndex={0} role="region" aria-label="Table">
          <table>
            <thead>
              <tr>
                {tb.header.map((cell, i) => (
                  <th key={i} style={align(cell.align)}>
                    {inline(cell.tokens, ctx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tb.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, i) => (
                    <td key={i} style={align(cell.align)}>
                      {inline(cell.tokens, ctx)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "html":
      return (
        <p key={key} className="pl-raw">
          {(t as Tokens.HTML).text}
        </p>
      );
    default:
      return "raw" in t ? <p key={key}>{t.raw}</p> : null;
  }
}

/** A list item's content: tight items are inline text, loose ones blocks. */
function listItem(item: Tokens.ListItem, ctx: Ctx): ReactNode {
  return item.tokens.map((t, i) =>
    t.type === "text" || t.type === "checkbox" ? (
      <Fragment key={i}>{inlineOne(t, ctx)}</Fragment>
    ) : (
      block(t, ctx, i)
    ),
  );
}

function blocks(tokens: Token[], ctx: Ctx): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i]!;
    if (t.type === "heading") {
      const h = t as Tokens.Heading;
      const text = plainText(h.tokens);
      const kind = isDecisionHeading(text) ? "decisions" : isOpenQuestionsHeading(text) ? "questions" : null;
      if (kind) {
        let end = i + 1;
        while (end < tokens.length) {
          const n = tokens[end]!;
          if (n.type === "heading" && (n as Tokens.Heading).depth <= h.depth) break;
          end++;
        }
        out.push(
          <section key={i} className={`pl-${kind}`} aria-label={text}>
            {block(h, ctx, i)}
            {blocks(tokens.slice(i + 1, end), ctx)}
          </section>,
        );
        i = end;
        continue;
      }
    }
    out.push(block(t, ctx, i));
    i++;
  }
  return out;
}

export interface MarkdownProps {
  tokens: Token[];
  /** The file's repo-relative path: links resolve against it. */
  path: string;
}

export function Markdown({ tokens, path }: MarkdownProps) {
  return <div className="pl-md">{blocks(tokens, { path })}</div>;
}

/** Inline content of a list item (the open questions list at the top of a plan). */
export function ItemContent({ item, path }: { item: Tokens.ListItem; path: string }) {
  return <>{listItem(item, { path })}</>;
}
