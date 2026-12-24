import { CardArt } from "../cards/art";
import { ART } from "./art";
import type { Card } from "./catalog";

/** A card as a row: small art, name and one-liner (inside a CardLink). */
export function CardRowBody({ card }: { card: Card }) {
  return (
    <>
      <CardArt id={card.key} name={card.name} className="card-row__art" set={ART} />
      <span className="card-row__text">
        <span className="card-row__name">{card.name}</span>
        <span className="visually-hidden">: </span>
        <span className="card-row__line">{card.line}</span>
      </span>
    </>
  );
}
