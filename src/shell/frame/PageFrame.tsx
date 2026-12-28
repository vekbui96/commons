import type { ReactNode } from "react";
import { AppShell, type AppShellProps } from "@/ui";
import { pageName } from "../cards/words";
import { AppFrame } from "./AppFrame";

export interface PageFrameProps extends AppShellProps {
  /** The app's id: its card's art. None on a page that is no app (not found). */
  appId?: string;
  /** Public site only: at the end of the bar. */
  barEnd?: ReactNode;
}

/**
 * What an app's page sits in. The public site: AppFrame, the look of its homepage. The private site keeps
 * the plain shell (AppShell). A build-time literal, so each build has only its own.
 */
export function PageFrame({ appId, barEnd, ...shell }: PageFrameProps) {
  if (import.meta.env.COMMONS_TARGET === "private") return <AppShell {...shell} />;
  if (!appId) return <AppFrame {...shell} barEnd={barEnd} />;
  return <AppFrame {...shell} appId={appId} barEnd={barEnd} title={pageName(appId, shell.title)} />;
}
