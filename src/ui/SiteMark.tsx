import { isPrivateSite, PRIVATE_SITE_TITLE } from "@/site";

/**
 * A small "Private" label, shown only on the private (tailnet-only) build so
 * it is obvious which Commons you are on. Renders nothing on the public site.
 */
export function SiteMark({ privateSite = isPrivateSite() }: { privateSite?: boolean }) {
  if (!privateSite) return null;
  return (
    <span className="ui-badge ui-site-mark" title={PRIVATE_SITE_TITLE}>
      Private
    </span>
  );
}
