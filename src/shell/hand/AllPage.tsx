import { useEffect, useMemo, useState } from "react";
import { listedApps } from "@/registry/registry";
import { availableTabs } from "@/tabs/registry";
import { Button, cx, ListEnd, ThemeToggle, useHasListEnd } from "@/ui";
import { CardLink } from "../cards/CardLink";
import { CardRowBody } from "./CardRowBody";
import { buildCards, groupCards, type Card } from "./catalog";
import { HandBar, HandHeader } from "./HandHeader";
import { checkIcon, plusIcon } from "./icons";
import { HAND_MAX, handOf, setPins, usePins } from "./pins";
import { useFind } from "./useFind";
import "../cards/designSystem";
import "../cards/cards.css";
import "./hand.css";

const BUILD_CARDS = buildCards(listedApps(), availableTabs());

export interface AllPageViewProps {
  cards: readonly Card[];
}

/** Every app by purpose, and which ones are in the hand on this device. */
export function AllPageView({ cards }: AllPageViewProps) {
  const pins = usePins();
  const hand = useMemo(() => handOf(cards, pins.keys).map((card) => card.key), [cards, pins.keys]);
  const groups = useMemo(() => groupCards(cards), [cards]);
  const find = useFind(cards);
  const hasEnd = useHasListEnd();
  const [full, setFull] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  function toggle(card: Card) {
    if (hand.includes(card.key)) {
      setPins(hand.filter((key) => key !== card.key));
      setFull(false);
    } else if (hand.length >= HAND_MAX) {
      setFull(true);
    } else {
      setPins([...hand, card.key]);
    }
  }

  return (
    <div className="hand-page" data-theme="table">
      <HandHeader onFind={find.open} />
      <main className="all">
        <h1 className="ui-poster">All apps</h1>
        <div className="all__hand">
          <p role="status">
            {full
              ? `Your hand is full at ${HAND_MAX}. Take a card out to add another.`
              : `${hand.length} of ${HAND_MAX} cards in your hand on this device.`}
            {!pins.saved && " This browser won't remember it after you close the page."}
          </p>
          {pins.keys !== null && (
            <Button
              variant="secondary"
              onClick={() => {
                setPins(null);
                setFull(false);
              }}
            >
              Use the default hand
            </Button>
          )}
        </div>
        <div className="all__groups">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`all-${group.id}`}>
              <h2 className="ui-poster ui-poster--sm" id={`all-${group.id}`}>
                {group.label}
              </h2>
              {group.id === "aside" && <p className="all__note">Not on the front page. They still open.</p>}
              <ul className="all__list">
                {group.cards.map((card) => {
                  const inHand = hand.includes(card.key);
                  return (
                    <li key={card.key} className="card-row">
                      <CardLink card={card} className="card-row__link">
                        <CardRowBody card={card} />
                      </CardLink>
                      <button
                        type="button"
                        className={cx("card-row__pin", inHand && "is-in")}
                        aria-pressed={inHand}
                        aria-label={`${card.name} in hand`}
                        onClick={() => toggle(card)}
                      >
                        {inHand ? checkIcon : plusIcon}
                        <span>{inHand ? "In hand" : "Add"}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        {/* A build module's rows: asking for a new app. */}
        {hasEnd && (
          <ul className="ui-list all__end">
            <ListEnd visibility="private" />
            <ListEnd visibility="public" />
          </ul>
        )}
      </main>
      <footer className="all__footer">
        <ThemeToggle />
      </footer>
      <HandBar onFind={find.open} />
      {find.dialog}
    </div>
  );
}

/** Every app (`#/all` on the private build only; AppRoutes.tsx). */
export default function AllPage() {
  return <AllPageView cards={BUILD_CARDS} />;
}
