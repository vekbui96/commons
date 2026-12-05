import type { StorybookConfig } from "@storybook/react-vite";

/**
 * The Commons Storybook: every shared component in src/ui plus the reusable
 * shell parts (rows, tiles, dialogs, the feedback toolbar and form). Private:
 * it is built only by scripts/build-components.mjs and served from the
 * private Commons at /components/commons/, composed into the "Components"
 * host (storybook/host). Never part of the Pages build.
 */
const config: StorybookConfig = {
  framework: { name: "@storybook/react-vite", options: {} },
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-a11y"],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  // Relative asset paths, so the build works from any sub-path (/components/commons/).
  viteFinal: (vite) => ({ ...vite, base: "./" }),
};

export default config;
