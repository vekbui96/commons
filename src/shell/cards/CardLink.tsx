import type { ComponentPropsWithoutRef, Ref } from "react";
import { Link } from "react-router";
import type { HandCard } from "./types";

export interface CardLinkProps extends Omit<ComponentPropsWithoutRef<"a">, "href"> {
  card: HandCard;
  linkRef?: Ref<HTMLAnchorElement>;
}

/** The real link behind a card or a row: a route here, or a site elsewhere in a new tab. */
export function CardLink({ card, linkRef, children, ...rest }: CardLinkProps) {
  if (card.href !== undefined) {
    return (
      <a {...rest} ref={linkRef} href={card.href} target="_blank" rel="noopener noreferrer">
        {children}
        <span className="visually-hidden"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link {...rest} ref={linkRef} to={card.to ?? "/"}>
      {children}
    </Link>
  );
}
