/**
 * Mermaid, loaded only when a plan has a diagram (`import("mermaid")` = its own
 * chunk, so no other app pays for it). Colours and font come from the design
 * system's roles at runtime, never literals. securityLevel "strict": mermaid
 * sanitises labels and drops click handlers and raw HTML.
 */
import { useEffect, useState } from "react";

let counter = 0;

/** Renders one diagram to an SVG string (throws on a syntax error). */
export async function renderMermaid(code: string): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  const css = getComputedStyle(document.documentElement);
  const role = (name: string) => css.getPropertyValue(name).trim();
  const dark =
    document.documentElement.dataset.theme === "dark" ||
    (document.documentElement.dataset.theme !== "light" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: "base",
    // style-guard-allow: mermaid's config key; the value is the design system's own --font-sans.
    fontFamily: role("--font-sans"),
    themeVariables: {
      darkMode: dark,
      background: role("--surface"),
      primaryColor: role("--surface-2"),
      primaryTextColor: role("--text"),
      primaryBorderColor: role("--line-strong"),
      secondaryColor: role("--accent-soft"),
      tertiaryColor: role("--bg"),
      lineColor: role("--text-muted"),
      textColor: role("--text"),
      mainBkg: role("--surface-2"),
      nodeBorder: role("--line-strong"),
      clusterBkg: role("--bg"),
      clusterBorder: role("--line"),
      edgeLabelBackground: role("--surface"),
      noteBkgColor: role("--accent-soft"),
      noteTextColor: role("--text"),
    },
  });
  const { svg } = await mermaid.render(`pl-mermaid-${++counter}`, code);
  return svg;
}

/** Changes whenever the site's theme does (the toggle's data-theme, or the system setting). */
export function useThemeKey(): string {
  const read = () =>
    `${document.documentElement.dataset.theme ?? "system"}:${window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light"}`;
  const [key, setKey] = useState(read);
  useEffect(() => {
    const update = () => setKey(read());
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    media?.addEventListener?.("change", update);
    return () => {
      observer.disconnect();
      media?.removeEventListener?.("change", update);
    };
  }, []);
  return key;
}
