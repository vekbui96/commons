import { useEffect, useMemo, type CSSProperties } from "react";
import { useProfile } from "@/profiles/useProfile";
import { listedApps, type RegisteredApp } from "@/registry/registry";
import { ThemeToggle } from "@/ui";
import { CardArt } from "../cards/art";
import { CardLink } from "../cards/CardLink";
import { TableLines } from "../cards/TableLines";
import { ProfileAvatar } from "../SiteAvatar";
import { guestCards } from "./guestCards";
import { BYLINE, EMPTY, HAND_LABEL, HEADLINE, HINT, NAME } from "./parts";
import "../cards/designSystem";
import "../cards/cards.css";
import "./guest.css";

const BUILD_APPS = listedApps();

export interface GuestHomeProps {
  apps?: readonly RegisteredApp[];
}

/**
 * The public homepage: what this place is, and the visitor's apps as a few cards dealt on the table. Every
 * card shows its name and is one plain link, so nothing has to be found by swiping. guest.css lays them
 * in a row on a wide screen and, on a phone, one over the other with the last one whole.
 */
export function GuestHome({ apps = BUILD_APPS }: GuestHomeProps) {
  const { filterApps } = useProfile();
  const cards = useMemo(() => guestCards(filterApps(apps)), [apps, filterApps]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="hand-page" data-theme="table">
      <header className="guest-header">
        <h1 className="ui-poster guest-header__name">{NAME}</h1>
        <ProfileAvatar />
      </header>
      <main className="guest">
        <div className="guest__intro">
          <p className="ui-poster guest__headline">{HEADLINE}</p>
          <p className="guest__hint">
            <strong className="guest__byline">{BYLINE}</strong> {cards.length > 0 ? HINT : EMPTY}
          </p>
        </div>
        <div className="guest__table">
          <TableLines />
          {cards.length > 0 && (
            <ul className="deal" aria-label={HAND_LABEL} style={{ "--count": cards.length } as CSSProperties}>
              {cards.map((card, i) => (
                <li key={card.key} className="deal__slot" style={{ "--i": i } as CSSProperties}>
                  <CardLink card={card} className="ui-playcard" data-theme="playing-card">
                    <span className="ui-playcard__title">{card.name}</span>
                    <CardArt id={card.key} name={card.name} className="ui-playcard__art" />
                    <span className="ui-playcard__text">
                      <span className="deal__line">{card.line}</span>
                    </span>
                  </CardLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
      <footer className="guest-footer">
        <ThemeToggle />
      </footer>
    </div>
  );
}
