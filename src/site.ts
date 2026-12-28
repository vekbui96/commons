/**
 * Which Commons this bundle is: the public one on GitHub Pages, or the private
 * one served tailnet-only from server-pc. Fixed at build time by COMMONS_TARGET
 * (see build/target.ts). The public bundle contains no private app at all.
 */
export type SiteTarget = "public" | "private";

export const SITE_TARGET: SiteTarget = import.meta.env.COMMONS_TARGET === "private" ? "private" : "public";

/** What the private site's badges say on hover. A build-time literal: the public bundle doesn't have the words. */
export const PRIVATE_SITE_TITLE =
  import.meta.env.COMMONS_TARGET === "private" ? "The private Commons, on the tailnet only" : undefined;

export function isPrivateSite(target: SiteTarget = SITE_TARGET): boolean {
  return target === "private";
}
