/**
 * The site-wide styles, all from the shared design system (@vekbui96/design-system,
 * pinned to a release tag in package.json): the commons theme's fonts, the shared
 * scale, the commons theme (palette, fonts, light + dark roles) and the global
 * element styles. The component CSS (every ui-* class) is imported by src/ui/index.ts.
 *
 * Commons defines no tokens of its own. A new colour, role or component goes into
 * the design system (Ve's repo, D:\projects\design-system), then the pin moves.
 * src/styles/guard.test.ts keeps app, shell and ui CSS on the package's roles.
 */
import "@vekbui96/design-system/fonts/commons.css";
import "@vekbui96/design-system/tokens.css";
import "@vekbui96/design-system/themes/commons.css";
// Scoped themes: one subtree opts in with data-theme (the Riftbound companion's root).
import "@vekbui96/design-system/scoped/riftbound.css";
import "@vekbui96/design-system/base.css";
