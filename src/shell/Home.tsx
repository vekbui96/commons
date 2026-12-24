import { Suspense, useCallback, useEffect, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { findInternalApp, listedApps, appPath, type RegisteredApp } from "@/registry/registry";
import {
  acceptsSub,
  appsForTab,
  availableTabs,
  resolveTab,
  subPath,
  tabPath,
  type SelectableTab,
} from "@/tabs/registry";
import type { AppsTab, PageTab, PanelTab, PanelViewProps, TabDefinition } from "@/tabs/types";
import { useProfile } from "@/profiles/useProfile";
import { HeaderAction, ListEnd, ListRow, SiteHeader, ThemeToggle, useHasListEnd } from "@/ui";
import { forgetPanel, lazyFor, lazyPanel } from "./lazyApp";
import { PanelErrorBoundary } from "./PanelErrorBoundary";
import { useTabBadges } from "./tabBadges";
import { fromTab, tabDomId } from "./navState";
import { ProfileAvatar } from "./SiteAvatar";
import { TabCarousel } from "./TabCarousel";
import "./home.css";

const PANEL_ID = "home-tabpanel";

/** A tab that shows one app (a page, or a link to `#/apps/<id>`) needs that app enabled. */
function tabEnabled(tab: TabDefinition, isEnabled: (appId: string) => boolean): boolean {
  if (tab.kind === "page") return isEnabled(tab.app);
  if (tab.kind === "link") {
    const match = /^#\/apps\/([a-z0-9-]+)/.exec(tab.url);
    return match ? isEnabled(match[1]!) : true;
  }
  return true;
}

export interface HomeProps {
  apps?: RegisteredApp[];
  tabs?: TabDefinition[];
  /**
   * The site's `/` is another page (the private homepage), so every tab,
   * the default one too, lives at its own `/tab/<id>`.
   */
  ownRoot?: boolean;
}

/**
 * The homepage: a sticky header (the "Commons" pill, the site avatar and the
 * tab carousel), then the selected tab's content. The page itself scrolls
 * under the header. The selected tab lives in the URL: `#/tab/<id>`, `#/` for
 * the default, and `#/tab/<id>/<sub>` for a panel with `subroutes` (Ops views).
 */
// This build's apps and tabs never change at runtime: work them out once.
const BUILD_APPS = listedApps();
const BUILD_TABS = availableTabs();

export function Home({ apps: allApps = BUILD_APPS, tabs: allTabs = BUILD_TABS, ownRoot = false }: HomeProps) {
  // The visitor's profile narrows what this build offers (public build only).
  const profile = useProfile();
  const apps = useMemo(() => profile.filterApps(allApps), [profile, allApps]);
  const tabs = useMemo(() => allTabs.filter((t) => tabEnabled(t, profile.isEnabled)), [profile, allTabs]);
  const { tabId, sub: subParam } = useParams();
  const navigate = useNavigate();
  const badges = useTabBadges();
  const tab = resolveTab(tabId, tabs);
  const pathOf = useCallback((id: string) => (ownRoot ? `/tab/${id}` : tabPath(id, tabs)), [ownRoot, tabs]);
  const here = tab ? pathOf(tab.id) : "/";
  // A sub-route only for a tab that opted in; anything else redirects to the tab.
  const sub = tab && subParam !== undefined && acceptsSub(tab, subParam) ? subParam : undefined;

  // An unknown tab id falls back to the default, and an unwanted sub-route to
  // its tab; make the URL say so.
  useEffect(() => {
    const badTab = tabId !== undefined && tab?.id !== tabId;
    const badSub = subParam !== undefined && sub === undefined;
    if (badTab || badSub) navigate(here, { replace: true });
  }, [tabId, tab, subParam, sub, here, navigate]);

  // The panel asks for another sub-route: a new history entry, unless it is already the URL.
  const changeSub = useCallback(
    (next: string | undefined) => {
      if (!tab || next === sub) return;
      navigate(next === undefined ? here : subPath(tab, next, tabs));
    },
    [tab, sub, here, tabs, navigate],
  );

  // A new tab starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab?.id]);

  function select(next: SelectableTab) {
    if (next.id !== tab?.id) navigate(pathOf(next.id));
  }

  // A full-width panel tab (Ops) widens the header, content and footer together.
  const fullWidth = tab?.kind === "panel" && tab.fullWidth === true;

  return (
    <div className="home" data-width={fullWidth ? "full" : undefined}>
      {/* home-header: kept as a hook; the Ops tab measures this header's height. */}
      <SiteHeader
        className="home-header"
        start={
          <h1 className="home-pill">
            <Link to="/" className="ui-header__pill home-pill__link">
              Commons
            </Link>
          </h1>
        }
        end={
          <>
            <ProfileAvatar />
            <HeaderAction />
          </>
        }
      >
        {tabs.length > 0 && (
          <TabCarousel
            tabs={tabs}
            selectedId={tab?.id}
            onSelect={select}
            panelId={PANEL_ID}
            badges={badges}
          />
        )}
      </SiteHeader>

      <main className="home__main">
        {tab ? (
          <section
            id={PANEL_ID}
            role="tabpanel"
            aria-labelledby={tabDomId(tab.id)}
            className="home__panel"
            tabIndex={-1}
          >
            {tab.kind === "apps" ? (
              <AppsPanel tab={tab} apps={appsForTab(tab, apps)} from={here} />
            ) : tab.kind === "page" ? (
              <PagePanel tab={tab} />
            ) : (
              <ViewPanel
                key={tab.id}
                tab={tab}
                sub={tab.subroutes ? sub : undefined}
                onSubChange={tab.subroutes ? changeSub : undefined}
              />
            )}
          </section>
        ) : (
          <p className="home__empty">Nothing here yet.</p>
        )}
      </main>

      <footer className="home__footer">
        <ThemeToggle />
      </footer>
    </div>
  );
}

function AppsPanel({ tab, apps, from }: { tab: AppsTab; apps: RegisteredApp[]; from: string }) {
  const headingId = `${PANEL_ID}-heading`;
  const hasEnd = useHasListEnd();
  return (
    <>
      <h2 className="home__label" id={headingId}>
        {tab.label} <span className="num">{apps.length}</span>
      </h2>
      {apps.length === 0 && !hasEnd ? (
        <p className="home__empty">Nothing here yet.</p>
      ) : (
        <ul className="ui-list" aria-labelledby={headingId}>
          {apps.map(({ manifest }) =>
            manifest.kind === "external" ? (
              <ListRow
                key={manifest.id}
                href={manifest.url}
                title={manifest.name}
                description={manifest.description}
                icon={manifest.icon}
                tint={manifest.tint}
              />
            ) : (
              <ListRow
                key={manifest.id}
                to={appPath(manifest.id)}
                state={fromTab(from)}
                title={manifest.name}
                description={manifest.description}
                icon={manifest.icon}
                tint={manifest.tint}
              />
            ),
          )}
          {/* A build module's last row (private build: nothing in the public one). */}
          <ListEnd visibility={tab.filter.appVisibility} />
        </ul>
      )}
    </>
  );
}

function PagePanel({ tab }: { tab: PageTab }) {
  const app = findInternalApp(tab.app);
  const Component = app ? lazyFor(app) : null;
  if (!Component) return <p className="home__empty">Nothing here yet.</p>;
  return (
    <>
      <h2 className="visually-hidden">{tab.label}</h2>
      <Suspense fallback={<p className="loading">Loading…</p>}>
        <Component />
      </Suspense>
    </>
  );
}

/** A panel tab's view, behind an error boundary so one broken tab never blanks the page. */
function ViewPanel({ tab, sub, onSubChange }: { tab: PanelTab } & PanelViewProps) {
  return (
    <>
      <h2 className="visually-hidden">{tab.label}</h2>
      <PanelErrorBoundary onReset={() => forgetPanel(tab.load)}>
        <Suspense fallback={<p className="loading">Loading…</p>}>
          <PanelView load={tab.load} sub={sub} onSubChange={onSubChange} />
        </Suspense>
      </PanelErrorBoundary>
    </>
  );
}

// Looked up at render, so a retry after forgetPanel imports the chunk again.
function PanelView({ load, ...props }: { load: PanelTab["load"] } & PanelViewProps) {
  const Component = lazyPanel(load);
  return <Component {...props} />;
}
