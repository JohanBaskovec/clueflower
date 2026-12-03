import { type CardKind, type CardView, canPickFor, type GameView, guesserOf } from "@clueflower/shared";
import { useState } from "react";
import { useConnection } from "../ConnectionContext.js";

export const KIND_ICON: Record<CardKind, string> = { flower: "🌸", weed: "🌿", amanita: "🍄" };
const KIND_NAME: Record<CardKind, string> = { flower: "flower", weed: "weed", amanita: "Amanita" };

interface Props {
  game: GameView;
  partner: string;
}

export function Board({ game, partner }: Props) {
  const connection = useConnection();
  const [error, setError] = useState<string | null>(null);
  const columns = Math.ceil(Math.sqrt(game.cards.length));
  const picking = guesserOf(game) === game.you;

  async function pick(index: number) {
    setError(await connection.sendAction({ type: "guess", index }));
  }

  return (
    <>
      <div className="board" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {game.cards.map((card, index) => (
          <CardTile
            key={`${card.word}-${index}`}
            card={card}
            partner={partner}
            clickable={picking && canPickFor(card, true)}
            onPick={() => pick(index)}
          />
        ))}
      </div>
      <p className="board-legend muted">
        Tints show <strong>your</strong> side of the key: the cards {partner} should find from your clues.{" "}
        <span className="legend-badge">🌿</span> bottom left: a weed on your side · bottom right: a weed on {partner}'s side.
      </p>
      {error && <p className="error">{error}</p>}
    </>
  );
}

function CardTile(props: { card: CardView; partner: string; clickable: boolean; onPick: () => void }) {
  const { card, partner, clickable, onPick } = props;
  const poisoned =
    (card.pickedForYou && card.yours === "amanita") || (card.pickedForThem && card.theirs === "amanita");
  const classes = ["card", `mine-${card.yours}`];
  if (card.bloomed) classes.push("bloomed");
  else if (poisoned) classes.push("poisoned");
  if (clickable) classes.push("clickable");

  const label = [
    card.word,
    card.bloomed ? "bloomed" : `${KIND_NAME[card.yours]} on your side`,
    card.pickedForYou && !card.bloomed ? "picked as a weed on your side" : null,
    card.pickedForThem && !card.bloomed ? `picked as a weed on ${partner}'s side` : null,
    card.theirs && !card.pickedForThem ? `${KIND_NAME[card.theirs]} on ${partner}'s side` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const icon = card.bloomed ? KIND_ICON.flower : poisoned ? KIND_ICON.amanita : KIND_ICON[card.yours];
  return (
    <button type="button" className={classes.join(" ")} disabled={!clickable} onClick={onPick} aria-label={label}>
      <span className="card-icon" aria-hidden="true">{icon}</span>
      <span className="card-word">{card.word}</span>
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
