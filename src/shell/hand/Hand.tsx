import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { cx } from "@/ui";
import { CardArt } from "../cards/art";
import { CardLink } from "../cards/CardLink";
import type { Live } from "../cards/types";
import { ART } from "./art";
import type { Card } from "./catalog";

const FRONT_KEY = "commons-hand-front";
/** How far a finger moves for the next card. */
const SWIPE_STEP = 56;
/** Less than this is a tap. */
const SWIPE_START = 10;

function rememberedFront(): string | null {
  try {
    return sessionStorage.getItem(FRONT_KEY);
  } catch {
    return null;
  }
}

function rememberFront(key: string): void {
  try {
    sessionStorage.setItem(FRONT_KEY, key);
  } catch {
    // Only the place in the hand is lost.
  }
}

export interface HandProps {
  cards: readonly Card[];
  live?: Readonly<Record<string, Live>>;
}

/**
 * The hand: a fan of cards, each a real link, in the order they are read. One card is in front.
 *
 * - Mouse: pointing at a card brings it forward; a click opens it.
 * - Touch: swipe to go through the hand; a tap on a card behind brings it forward, a tap on the
 *   front card opens it.
 * - Keyboard: Tab or the arrow keys, Home and End; the focused card comes forward; Enter opens it.
 *
 * The fan itself is CSS (hand.css): `--from-front` places cards on a phone, where the fan turns
 * with the front card, and `--from-middle` on wide screens, where it stands still.
 */
export function Hand({ cards, live = {} }: HandProps) {
  const [frontKey, setFrontKey] = useState<string | null>(rememberedFront);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const listRef = useRef<HTMLUListElement>(null);
  const swipe = useRef<{ x: number; y: number; start: number; moved: boolean } | null>(null);
  /** The card behind that a finger went down on, until the click. */
  const tappedBehind = useRef<number | null>(null);

  const middle = Math.floor((cards.length - 1) / 2);
  const found = cards.findIndex((card) => card.key === frontKey);
  const front = found >= 0 ? found : middle;

  const bring = useCallback(
    (index: number) => {
      const card = cards[Math.max(0, Math.min(cards.length - 1, index))];
      if (!card) return;
      setFrontKey(card.key);
      rememberFront(card.key);
    },
    [cards],
  );

  // A swipe is ours, not the browser's: without this Chrome starts a fling when the finger lifts, and
  // the next tap only stops that fling (no click). React's own touch listeners can't prevent it.
  useEffect(() => {
    const el = listRef.current;
    const claim = (event: TouchEvent) => {
      if (swipe.current?.moved && event.cancelable) event.preventDefault();
    };
    el?.addEventListener("touchmove", claim, { passive: false });
    return () => el?.removeEventListener("touchmove", claim);
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const at = links.current.indexOf(document.activeElement as HTMLAnchorElement);
    if (at < 0) return;
    const targets: Record<string, number> = {
      ArrowLeft: at - 1,
      ArrowRight: at + 1,
      Home: 0,
      End: cards.length - 1,
    };
    const next = targets[event.key];
    if (next === undefined || !cards[next]) return;
    event.preventDefault();
    links.current[next]?.focus({ preventScroll: true });
  }

  function onPointerDown(event: PointerEvent) {
    swipe.current = null;
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    swipe.current = { x: event.clientX, y: event.clientY, start: front, moved: false };
  }

  function onPointerMove(event: PointerEvent) {
    const s = swipe.current;
    if (!s || !event.isPrimary) return;
    const dx = event.clientX - s.x;
    if (Math.abs(dx) > SWIPE_START && Math.abs(dx) > Math.abs(event.clientY - s.y)) s.moved = true;
    if (s.moved) bring(s.start - Math.round(dx / SWIPE_STEP));
  }

  // A swipe can end in a click on the card under the finger: not a tap.
  function onClickCapture(event: MouseEvent) {
    const swiped = swipe.current?.moved === true;
    const behind = tappedBehind.current;
    swipe.current = null;
    tappedBehind.current = null;
    if (swiped || behind !== null) event.preventDefault();
    // Not left to focus: Safari on iOS doesn't focus a tapped link.
    if (!swiped && behind !== null) bring(behind);
  }

  return (
    <ul
      ref={listRef}
      className="hand"
      aria-label="Your hand"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerCancel={() => {
        // The browser took the touch over (a scroll): no click follows it.
        swipe.current = null;
        tappedBehind.current = null;
      }}
      onClickCapture={onClickCapture}
    >
      {cards.map((card, i) => {
        const label = live[card.key];
        const isFront = i === front;
        return (
          <li
            key={card.key}
            className={cx("hand__slot", isFront && "is-front")}
            style={
              {
                "--from-front": i - front,
                "--from-middle": i - (cards.length - 1) / 2,
                zIndex: 20 - Math.abs(i - front),
              } as CSSProperties
            }
          >
            <CardLink
              card={card}
              linkRef={(el) => {
                links.current[i] = el;
              }}
              className={cx(
                "ui-playcard",
                !isFront && "ui-playcard--behind",
                i > front && "ui-playcard--end",
              )}
              data-theme="playing-card"
              draggable={false}
              onFocus={() => bring(i)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") bring(i);
              }}
              onPointerDown={(event) => {
                tappedBehind.current = event.pointerType !== "mouse" && !isFront ? i : null;
              }}
            >
              <span className="ui-playcard__title">{card.name}</span>
              <CardArt id={card.key} name={card.name} className="ui-playcard__art" set={ART} />
              <span className="ui-playcard__text">{card.line}</span>
              {label && (
                <span className="ui-playcard__live">
                  {label.n}
                  <span className="hand__live-word"> {label.word}</span>
                </span>
              )}
            </CardLink>
          </li>
        );
      })}
    </ul>
  );
}
