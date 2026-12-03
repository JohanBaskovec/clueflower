import { type CardKind, type CardView, canPickFor, canPickNow, type GameView, type Problem } from "@clueflower/shared";
import { type CSSProperties, useEffect, useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import type { Messages, Name } from "../i18n/messages.js";
import { useI18n } from "../i18n/I18nContext.js";

export const KIND_ICON: Record<CardKind, string> = { flower: "🌸", weed: "🌿", amanita: "🍄" };

/** Pictures for bloomed cards, given to the first cards to bloom in this order. */
const CARD_ART = [
  "beets",
  "butternut",
  "cucumbers",
  "cabbage",
  "tomatoes",
  "carrots",
  "green-beans",
  "peas",
  "zucchini",
  "flower-bed",
  "radishes",
  "peppers",
  "rhubarb",
].map((name) => `/cards/${name}.webp`);

/** Card index → picture, following the order in which cards bloomed. */
function artByCard(game: GameView): Map<number, string> {
  const bloomed = game.log.flatMap((e) => (e.type === "reveal" && e.kind === "flower" ? [e.index] : []));
  return new Map(bloomed.slice(0, CARD_ART.length).map((index, i) => [index, CARD_ART[i] as string]));
}

interface Props {
  game: GameView;
  partner: Name;
}

export function Board({ game, partner }: Props) {
  const connection = useConnection();
  const { t, describe } = useI18n();
  const [error, setError] = useState<Problem | null>(null);
  const columns = Math.ceil(Math.sqrt(game.cards.length));
  const picking = canPickNow(game);
  const art = artByCard(game);

  // Load the next pictures in line early, so a card shows its picture as soon as it blooms.
  useEffect(() => {
    for (const src of CARD_ART.slice(art.size, art.size + 2)) new Image().src = src;
  }, [art.size]);

  async function pick(index: number) {
    setError(await connection.sendAction({ type: "guess", index }));
  }

  return (
    <>
      <div
        className="board"
        lang={game.language}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {game.cards.map((card, index) => (
          <CardTile
            key={`${card.word}-${index}`}
            card={card}
            partner={partner}
            t={t}
            art={card.bloomed ? art.get(index) : undefined}
            clickable={picking && canPickFor(card, true)}
            onPick={() => pick(index)}
          />
        ))}
      </div>
      <p className="board-legend muted">{t.board.legend(partner)}</p>
      {error && <p className="error">{describe(error)}</p>}
    </>
  );
}

interface CardTileProps {
  card: CardView;
  partner: Name;
  t: Messages;
  /** Picture for a bloomed card, if it has one. */
  art: string | undefined;
  clickable: boolean;
  onPick: () => void;
}

function CardTile({ card, partner, t, art, clickable, onPick }: CardTileProps) {
  const poisoned =
    (card.pickedForYou && card.yours === "amanita") || (card.pickedForThem && card.theirs === "amanita");
  const classes = ["card", `mine-${card.yours}`];
  if (card.bloomed) classes.push("bloomed");
  else if (poisoned) classes.push("poisoned");
  if (clickable) classes.push("clickable");
  if (art) classes.push("with-art");

  const label = [
    card.word,
    card.bloomed ? t.board.bloomed : t.board.onYourSide(t.kinds[card.yours]),
    card.pickedForYou && !card.bloomed ? t.board.weedOnYourSide : null,
    card.pickedForThem && !card.bloomed ? t.board.weedOnTheirSide(partner) : null,
    card.theirs && !card.pickedForThem ? t.board.onTheirSide(t.kinds[card.theirs], partner) : null,
  ]
    .filter(Boolean)
    .join(", ");

  const icon = card.bloomed ? KIND_ICON.flower : poisoned ? KIND_ICON.amanita : KIND_ICON[card.yours];
  return (
    <button
      type="button"
      className={classes.join(" ")}
      disabled={!clickable}
      onClick={onPick}
      aria-label={label}
      style={art ? { backgroundImage: `url(${art})` } : undefined}
      title={art ? card.word : undefined}
    >
      <span className="card-icon" aria-hidden="true">{icon}</span>
      <span className="card-word" style={{ "--letters": [...card.word].length } as CSSProperties}>
        {card.word}
      </span>
      {!card.bloomed && card.pickedForYou && card.yours === "weed" && (
        <span className="badge weed-you" aria-hidden="true">🌿</span>
      )}
      {!card.bloomed && card.pickedForThem && card.theirs === "weed" && (
        <span className="badge weed-them" aria-hidden="true">🌿</span>
      )}
      {!card.bloomed && card.theirs && !card.pickedForThem && (
        <span className="badge theirs" aria-hidden="true">{KIND_ICON[card.theirs]}</span>
      )}
    </button>
  );
}
