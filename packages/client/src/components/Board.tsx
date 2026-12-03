import type { CardKind, CardView, GameView } from "@clueflower/shared";
import { useState } from "react";
import { useConnection } from "../ConnectionContext.js";

export const KIND_ICON: Record<CardKind, string> = { flower: "🌸", weed: "🌿", amanita: "🍄" };
const KIND_NAME: Record<CardKind, string> = { flower: "flower", weed: "weed", amanita: "Amanita" };

interface Props {
  game: GameView;
  canPick: boolean;
}

export function Board({ game, canPick }: Props) {
  const connection = useConnection();
  const [error, setError] = useState<string | null>(null);
  const columns = Math.ceil(Math.sqrt(game.cards.length));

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
            clickable={canPick && !card.revealed}
            onPick={() => pick(index)}
          />
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </>
  );
}

function CardTile({ card, clickable, onPick }: { card: CardView; clickable: boolean; onPick: () => void }) {
  const classes = ["card"];
  if (card.kind) classes.push(card.kind);
  classes.push(card.revealed ? "revealed" : "hidden");
  if (clickable) classes.push("clickable");

  const label = card.kind
    ? `${card.word}, ${KIND_NAME[card.kind]}${card.revealed ? ", revealed" : ""}`
    : card.word;

  return (
    <button type="button" className={classes.join(" ")} disabled={!clickable} onClick={onPick} aria-label={label}>
      {card.kind && <span className="card-icon" aria-hidden="true">{KIND_ICON[card.kind]}</span>}
      <span className="card-word">{card.word}</span>
    </button>
  );
}
