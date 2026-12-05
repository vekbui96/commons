import type { Decorator, Preview } from "@storybook/react-vite";
import { MemoryRouter } from "react-router-dom";
// The same design system files as src/styles/design-system.ts + src/ui/index.ts.
import "@vekbui96/design-system/fonts/commons.css";
import "@vekbui96/design-system/tokens.css";
import "@vekbui96/design-system/themes/commons.css";
import "@vekbui96/design-system/base.css";
import "@vekbui96/design-system/components.css";

/** Light / dark from the toolbar: the same <html data-theme> the site's ThemeToggle sets. */
const withTheme: Decorator = (Story, context) => {
  // Set before the story renders, so it paints in the right theme at once.
  document.documentElement.setAttribute("data-theme", context.globals.theme === "dark" ? "dark" : "light");
  return <Story />;
};

/** Links (ListRow, AppShell) need a router; a story can set its start route with `parameters.route`. */
const withRouter: Decorator = (Story, context) => {
  const route = typeof context.parameters.route === "string" ? context.parameters.route : "/";
  return (
    <MemoryRouter
      key={route}
      initialEntries={[route]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Story />
    </MemoryRouter>
  );
};

const preview: Preview = {
  decorators: [withRouter, withTheme],
  globalTypes: {
    theme: {
      description: "Theme (the design system's commons theme)",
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
    layout: "padded",
    // The two widths every Commons change is checked at (CLAUDE.md).
    viewport: {
      options: {
        phone: { name: "Phone 390", styles: { width: "390px", height: "844px" }, type: "mobile" },
        desktop: { name: "Desktop 1440", styles: { width: "1440px", height: "900px" }, type: "desktop" },
      },
    },
    a11y: { test: "todo" },
    controls: { expanded: true },
  },
};

export default preview;
