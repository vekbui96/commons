import { AppShell, type AppShellProps } from "@/ui";
import { pageName } from "../cards/words";
import { AppFrame } from "./AppFrame";

export interface PageFrameProps extends AppShellProps {
  /** The app's id: its card's art. None on a page that is no app (not found). */
  appId?: string;
}

/**
 * What an app's page sits in. The public site: AppFrame, the look of its homepage. The private site keeps
 * the plain shell (AppShell). A build-time literal, so each build has only its own.
 */
export function PageFrame({ appId, ...shell }: PageFrameProps) {
  if (import.meta.env.COMMONS_TARGET === "private") return <AppShell {...shell} />;
  if (!appId) return <AppFrame {...shell} />;
  return <AppFrame {...shell} appId={appId} title={pageName(appId, shell.title)} />;
}
