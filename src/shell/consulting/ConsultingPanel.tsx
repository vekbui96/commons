import { useCallback, useEffect, useRef, useState } from "react";
import type { PanelViewProps } from "@/tabs/types";
import { isTabSub } from "@/tabs/validate";
import { Button } from "@/ui";
import { consultingPanelMounted, reportConsultingCount } from "./background";
import { CONSULTING_API_BASE, CONSULTING_SESSION_URL, CONSULTING_TIMEOUT_MS, standaloneUrl } from "./config";
import { isConsultingDeskModule, loadConsultingDesk, type DeskMountHandle, currentTheme } from "./module";
import "./consulting.css";

/**
 * The Consulting tab (private build only): the consulting desk, loaded live
 * from its own build on this origin (`/consulting/embed/v1.js`, private repo
 * vekbui96/consulting) and mounted as `<consulting-desk>`.
 * docs/consulting-desk-contract.md is the contract. The element's requests go
 * straight to the commons-api app (`/api/apps/consulting/`), like the Ops and
 * NFC tabs, outside the src/api/client.ts rule.
 *
 * Route: `#/tab/consulting` = the desk's home, `#/tab/consulting/<route>` =
 * a client's workspace (`c001-acme`) or a desk view (`agents`, `agent-<id>`,
 * `workflows`, `workflow-<id>`; the contract's "Routes"). The sub-route goes in
 * as `clientId` (then the `client` attribute); `consulting-desk:navigate` drives it.
 */

function forcedColorsQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia("(forced-colors: active)") : null;
}

function homeHeader(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".home-header");
}

function deskElement(host: HTMLElement | null, handle: DeskMountHandle | null): Element | null {
  return handle?.element instanceof Element
    ? handle.element
    : (host?.querySelector("consulting-desk") ?? null);
}

type Status = "loading" | "mounted" | "unreachable" | "crashed";

export interface ConsultingPanelViewProps extends PanelViewProps {
  /** The loader seam (tests inject a fake desk). */
  load?: () => Promise<unknown>;
  timeoutMs?: number;
  stickyHeader?: () => HTMLElement | null;
}

export function ConsultingPanelView({
  load = loadConsultingDesk,
  timeoutMs = CONSULTING_TIMEOUT_MS,
  sub,
  onSubChange,
  stickyHeader = homeHeader,
}: ConsultingPanelViewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<DeskMountHandle | null>(null);
  const subRef = useRef(sub);
  subRef.current = sub;
  const onSubChangeRef = useRef(onSubChange);
  onSubChangeRef.current = onSubChange;
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let handle: DeskMountHandle | null = null;
    setStatus("loading");

    void (async () => {
      let mod: unknown;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        mod = await Promise.race([
          load(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("timed out")), timeoutMs);
          }),
        ]);
      } catch (err) {
        if (!cancelled)
          console.warn(
            `consulting: couldn't load the desk: ${err instanceof Error ? err.message : String(err)}`,
          );
        mod = null;
      } finally {
        clearTimeout(timer);
      }
      if (cancelled) return;
      const el = hostRef.current;
      if (!isConsultingDeskModule(mod) || !el) {
        setStatus("unreachable");
        return;
      }
      const crash = (err: unknown) => {
        if (cancelled) return;
        console.error("consulting desk:", err instanceof Error ? err.message : String(err));
        handle?.unmount();
        handle = null;
        handleRef.current = null;
        setStatus("crashed");
      };
      try {
        const clientId = subRef.current;
        handle = mod.mount(el, {
          apiBase: CONSULTING_API_BASE,
          sessionUrl: CONSULTING_SESSION_URL,
          ...(clientId !== undefined && { clientId }),
          embedded: true,
          theme: currentTheme(),
          forcedColors: forcedColorsQuery()?.matches ?? false,
          onError: crash,
        });
        handleRef.current = handle;
        setStatus("mounted");
      } catch (err) {
        crash(err);
      }
    })();

    return () => {
      cancelled = true;
      handle?.unmount();
      handle = null;
      handleRef.current = null;
    };
  }, [attempt, load, timeoutMs]);

  // While mounted, the element's count events drive the badge.
  useEffect(() => {
    if (status !== "mounted") return;
    return consultingPanelMounted();
  }, [status]);

  // The route drives the open client (`client` attribute; none = home).
  useEffect(() => {
    if (status !== "mounted") return;
    const node = deskElement(hostRef.current, handleRef.current);
    if (!node) return;
    if (sub === undefined) {
      if (node.hasAttribute("client")) node.removeAttribute("client");
    } else if (node.getAttribute("client") !== sub) {
      node.setAttribute("client", sub);
    }
  }, [status, sub]);

  // The element switched view: the route follows (Back and bookmarks work).
  // An id too long for a sub-route stays out of the URL rather than sending the desk home.
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const onNavigate = (event: Event) => {
      const clientId = (event as CustomEvent<{ clientId?: unknown }>).detail?.clientId;
      const next = typeof clientId === "string" ? clientId : undefined;
      if (next !== undefined && !isTabSub(next)) return;
      if (next === subRef.current) return;
      onSubChangeRef.current?.(next);
    };
    el.addEventListener("consulting-desk:navigate", onNavigate);
    return () => el.removeEventListener("consulting-desk:navigate", onNavigate);
  }, []);

  // The workspace header sticks just under the Commons header.
  useEffect(() => {
    const el = hostRef.current;
    const header = stickyHeader();
    if (!el || !header) return;
    const update = () => {
      el.style.setProperty(
        "--consulting-sticky-top",
        `${Math.ceil(header.getBoundingClientRect().height)}px`,
      );
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, [stickyHeader]);

  // Theme passthrough: custom properties inherit; setTheme covers the rest.
  useEffect(() => {
    if (status !== "mounted") return;
    const root = document.documentElement;
    const query = forcedColorsQuery();
    const push = () => handleRef.current?.setTheme(currentTheme(root), query?.matches ?? false);
    const observer = new MutationObserver(push);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    query?.addEventListener?.("change", push);
    return () => {
      observer.disconnect();
      query?.removeEventListener?.("change", push);
    };
  }, [status]);

  // The tab badge: overdue next steps plus gates, from the element.
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const onCount = (event: Event) => {
      const detail = (event as CustomEvent<{ count?: unknown }>).detail;
      reportConsultingCount(typeof detail?.count === "number" ? detail.count : 0);
    };
    el.addEventListener("consulting-desk:count", onCount);
    return () => el.removeEventListener("consulting-desk:count", onCount);
  }, []);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return (
    <div className="consulting-panel">
      {status === "loading" && <ConsultingSkeleton />}
      {status === "unreachable" && (
        <ConsultingNotice message="The consulting desk didn't load." onRetry={retry} />
      )}
      {status === "crashed" && (
        <ConsultingNotice message="Something went wrong in this tab." onRetry={retry} />
      )}
      <div
        ref={hostRef}
        className="consulting-panel__host"
        hidden={status !== "mounted"}
        data-testid="consulting-host"
      />
    </div>
  );
}

function ConsultingSkeleton() {
  return (
    <div className="consulting-skeleton" role="status">
      <span className="visually-hidden">Loading Consulting…</span>
      <div className="consulting-skeleton__line consulting-skeleton__line--title" aria-hidden="true" />
      <div className="consulting-skeleton__row" aria-hidden="true" />
      <div className="consulting-skeleton__row" aria-hidden="true" />
      <div className="consulting-skeleton__line consulting-skeleton__line--short" aria-hidden="true" />
    </div>
  );
}

function ConsultingNotice({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="consulting-notice" role="alert">
      <p className="consulting-notice__text">{message}</p>
      <div className="consulting-notice__actions">
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
        <a className="consulting-notice__link" href={standaloneUrl()}>
          Open the desk on its own page
        </a>
      </div>
    </div>
  );
}

export default function ConsultingPanel({ sub, onSubChange }: PanelViewProps) {
  return <ConsultingPanelView sub={sub} onSubChange={onSubChange} />;
}
