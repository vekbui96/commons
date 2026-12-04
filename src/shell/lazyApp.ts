import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { RegisteredApp } from "@/registry/registry";
import type { PanelTab, PanelViewProps } from "@/tabs/types";

// One lazy component per app, created once so re-renders don't remount it.
// Shared by AppHost (#/apps/<id>) and page tabs.
const lazyCache = new Map<string, LazyExoticComponent<ComponentType>>();

export function lazyFor(app: RegisteredApp): LazyExoticComponent<ComponentType> | null {
  if (!app.load) return null;
  let component = lazyCache.get(app.manifest.id);
  if (!component) {
    component = lazy(app.load);
    lazyCache.set(app.manifest.id, component);
  }
  return component;
}

// The same for panel tabs, keyed by the tab's loader.
type PanelLoad = PanelTab["load"];
const panelCache = new WeakMap<PanelLoad, LazyExoticComponent<ComponentType<PanelViewProps>>>();

export function lazyPanel(load: PanelLoad): LazyExoticComponent<ComponentType<PanelViewProps>> {
  let component = panelCache.get(load);
  if (!component) {
    // A view without props simply ignores `sub` / `onSubChange` (only set for `subroutes` tabs).
    component = lazy(load as () => Promise<{ default: ComponentType<PanelViewProps> }>);
    panelCache.set(load, component);
  }
  return component;
}

/** Drops a panel's cached lazy component, so a retry imports its chunk again. */
export function forgetPanel(load: PanelLoad): void {
  panelCache.delete(load);
}
