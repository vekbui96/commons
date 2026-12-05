import type { Preview } from "@storybook/react-vite";

/**
 * The host's toolbar. Composed Storybooks don't bring their own toolbars, so
 * the host declares the switches they all share: `theme` (light / dark; every
 * app's Storybook reads globals.theme) and the 390 / 1440 viewports.
 */
const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Theme (each app's light / dark)",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light" },
  parameters: {
    viewport: {
      options: {
        phone: { name: "Phone 390", styles: { width: "390px", height: "844px" }, type: "mobile" },
        desktop: { name: "Desktop 1440", styles: { width: "1440px", height: "900px" }, type: "desktop" },
      },
    },
  },
};

export default preview;
