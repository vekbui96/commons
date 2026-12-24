import { useEffect, useMemo } from "react";
import { Link } from "react-router";
import { listedApps } from "@/registry/registry";
import { availableTabs } from "@/tabs/registry";
import { useTabBadges } from "../tabBadges";
import { buildCards, groupCards, type Card } from "./catalog";
import { CardLink } from "./CardLink";
import { Hand } from "./Hand";
import { HandBar, HandHeader } from "./HandHeader";
import { handOf, usePins } from "./pins";
import { buildToday, liveLabels, type TodaySources } from "./today";
import { TodayPanel } from "./TodayPanel";
import { useFind } from "./useFind";
import { useToday } from "./useToday";
import "./designSystem";
import "./hand.css";

const BUILD_CARDS = buildCards(listedApps(), availableTabs());

export interface HandHomeViewProps {
  cards: readonly Card[];
  sources: TodaySources;
  onRetry: () => void;
}

/** The private homepage without its data: what's waiting, every app by purpose, and the hand. */
export function HandHomeView({ cards, sources, onRetry }: HandHomeViewProps) {
  const pins = usePins();
  const badges = useTabBadges();
  const hand = useMemo(() => handOf(cards, pins.keys), [cards, pins.keys]);
  const groups = useMemo(() => groupCards(cards).filter((g) => g.id !== "aside"), [cards]);
  const find = useFind(cards);
  const today = buildToday(sources);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="hand-page" data-theme="table">
      <HandHeader home total={cards.length} onFind={find.open} />
      <main className="hand-home">
        <TodayPanel today={today} onRetry={onRetry} />
        <nav className="piles" aria-label="Apps by purpose">
          {groups.map((group) => (
            <div key={group.id}>
              <h2 className="ui-poster ui-poster--sm">{group.label}</h2>
              <ul>
                {group.cards.map((card) => (
                  <li key={card.key}>
                    <CardLink card={card} className="piles__link">
                      {card.name}
                    </CardLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="hand-home__table">
          <svg
            className="hand-home__lines"
            viewBox="0 0 1000 500"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M500 500V-60M500 500 180-60M500 500 820-60M500 500-60 120M500 500 1060 120" />
            <circle cx="500" cy="500" r="190" />
            <circle cx="500" cy="500" r="330" />
            <circle cx="500" cy="500" r="470" />
          </svg>
          {hand.length > 0 ? (
            <Hand cards={hand} live={liveLabels(sources, badges)} />
          ) : (
            <p className="hand-home__empty">
              Your hand is empty. <Link to="/all">Pick some cards</Link>
            </p>
          )}
        </div>
      </main>
      <HandBar total={cards.length} onFind={find.open} />
      {find.dialog}
    </div>
  );
}

/** The private homepage (`#/` on the private build only; AppRoutes.tsx). */
export default function HandHome() {
  const { sources, retry } = useToday();
  return <HandHomeView cards={BUILD_CARDS} sources={sources} onRetry={retry} />;
}
