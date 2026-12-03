import type { GameView, RoomView } from "@clueflower/shared";
import { useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import { ClueForm } from "./ClueForm.js";

export function TurnPanel({ room, game }: { room: RoomView; game: GameView }) {
  const connection = useConnection();
  const [error, setError] = useState<string | null>(null);
  const partnerIsAi = room.seats.some((s) => s.isAi);
  const partner = partnerIsAi ? (room.ai?.kind === "claude" ? "Claude" : "The practice bot") : "Your partner";

  if (game.phase === "won" || game.phase === "lost") {
    const last = game.log.at(-1);
    const message =
      game.phase === "won"
        ? `The garden is in full bloom! ${last?.type === "won" ? `${last.daysLeft} day${last.daysLeft === 1 ? "" : "s"} to spare.` : ""}`
        : game.lossReason === "amanita"
          ? "The Amanita poisoned the garden. 🍄"
          : "The season ended before every flower bloomed.";
    return (
      <div className={`panel turn ${game.phase}`}>
        <h2>{message}</h2>
        <p className="muted">The whole key is now shown on the board.</p>
        <button type="button" className="primary" onClick={async () => setError(await connection.requestRematch())}>
          Play again (swap roles)
        </button>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  const aiNote = room.ai?.error && <p className="banner warning">{room.ai.error}</p>;

  if (game.role === "clueGiver" && game.phase === "clue") {
    return (
      <div className="panel turn">
        {aiNote}
        <h2>Your clue</h2>
        <p className="muted">Link as many 🌸 flowers as you safely can. Stay far from the 🍄.</p>
        <ClueForm game={game} />
      </div>
    );
  }

  if (game.role === "seeker" && game.phase === "guess" && game.clue) {
    return (
      <div className="panel turn">
        {aiNote}
        <h2 className="clue">
          <span className="clue-word">{game.clue.word}</span> <span className="clue-count">{game.clue.count}</span>
        </h2>
        <p>
          Pick a card. You may pick <strong>{game.guessesLeft}</strong> more today.
        </p>
        <button
          type="button"
          disabled={game.guessesMade === 0}
          onClick={async () => setError(await connection.sendAction({ type: "endGuessing" }))}
        >
          Stop for today
        </button>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  // Partner's move.
  const doing =
    game.phase === "clue" ? "is thinking of a clue" : `is picking cards for "${game.clue?.word}" ${game.clue?.count}`;
  return (
    <div className="panel turn waiting-turn">
      {aiNote}
      <p>
        <span className="pulse" aria-hidden="true">🌱</span> {partner} {doing}…
      </p>
    </div>
  );
}
