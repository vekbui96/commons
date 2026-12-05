import type { StorybookConfig } from "@storybook/react-vite";
import { LIBRARY_REFS } from "../refs.ts";

/**
 * "Components": the composition host. One local page (About); one ref per app
 * Storybook under /components/<id>/ (scripts/build-components.mjs builds them
 * first and passes the ones that built in COMPONENTS_REFS). Same origin as the
 * private Commons, so refs are plain paths and the feedback addon can post.
 */
const ready = new Set((process.env.COMPONENTS_REFS ?? "").split(",").filter(Boolean));

const config: StorybookConfig = {
  framework: { name: "@storybook/react-vite", options: {} },
  stories: ["./About.stories.tsx"],
  addons: [],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  // Every ref is wired; one that didn't build this time is disabled, not deleted.
  refs: () =>
    Object.fromEntries(
      LIBRARY_REFS.map((ref) => [
        ref.id,
        { title: ref.title, url: `/components/${ref.id}`, disable: !ready.has(ref.id) },
      ]),
    ),
  viteFinal: (vite) => ({ ...vite, base: "./" }),
};

export default config;
