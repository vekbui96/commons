/**
 * The hand's look, from the shared design system: Grenze, the "table" and "playing-card" scoped
 * themes and the opt-in card styles. The third entry point of the package, next to
 * src/styles/design-system.ts and src/ui/index.ts, and its own file because those two are in the
 * public bundle: this one is imported only by the private homepage (src/styles/guard.test.ts).
 */
import "@vekbui96/design-system/fonts/hand.css";
import "@vekbui96/design-system/scoped/table.css";
import "@vekbui96/design-system/scoped/playing-card.css";
import "@vekbui96/design-system/optin/playcard.css";
