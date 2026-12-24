import { listedApps, registry } from "@/registry/registry";

/** Every public app in this repo, for the stories and tests (never imported by the site). */
export const publicApps = listedApps(registry, "public");

export const appsNamed = (...ids: string[]) => publicApps.filter((app) => ids.includes(app.manifest.id));
