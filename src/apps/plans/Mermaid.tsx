import { useEffect, useRef, useState } from "react";
import { renderMermaid, useThemeKey } from "./renderMermaid";

export interface MermaidProps {
  code: string;
}

/** A ```mermaid block as a diagram (lazy-loaded); the source is shown if it can't be drawn. */
export function Mermaid({ code }: MermaidProps) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const theme = useThemeKey();

  useEffect(() => {
    let live = true;
    setState("loading");
    renderMermaid(code).then(
      (svg) => {
        if (!live || !box.current) return;
        // mermaid's own output (securityLevel strict: sanitised, no scripts or handlers).
        box.current.innerHTML = svg;
        setState("ready");
      },
      () => live && setState("error"),
    );
    return () => {
      live = false;
    };
  }, [code, theme]);

  return (
    <figure className="pl-mermaid" data-state={state}>
      <div ref={box} className="pl-mermaid__svg" role="img" aria-label="Diagram" hidden={state !== "ready"} />
      {state === "loading" && (
        <p className="pl-muted" role="status">
          Drawing the diagram…
        </p>
      )}
      {state === "error" && (
        <>
          <p className="pl-muted">This diagram couldn't be drawn; here is its source.</p>
          <pre className="pl-code">
            <code>{code}</code>
          </pre>
        </>
      )}
    </figure>
  );
}
