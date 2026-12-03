import type { GameView, RoomView } from "@clueflower/shared";
import { useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import { partnerName } from "../names.js";
import { ClueForm } from "./ClueForm.js";

export function TurnPanel({ room, game }: { room: RoomView; game: GameView }) {
  const connection = useConnection();
  const [error, setError] = useState<string | null>(null);
  const partner = partnerName(room);
  const send = async (action: Parameters<typeof connection.sendAction>[0]) =>
    setError(await connection.sendAction(action));

  if (game.phase === "won" || game.phase === "lost") {
    const last = game.log.at(-1);
    const message =
      game.phase === "won"
        ? `The garden is in full bloom! ${last?.type === "won" ? `${last.daysLeft} day${last.daysLeft === 1 ? "" : "s"} to spare.` : ""}`
        : game.lossReason === "amanita"
          ? "An Amanita poisoned the garden. 🍄"
          : "The season ended before every flower bloomed.";
    return (
      <div className={`panel turn ${game.phase}`}>
        <h2>{message}</h2>
        <p className="muted">Both sides of the key are now shown: a small icon in the corner is {partner.name}'s side.</p>
        <button type="button" className="primary" onClick={async () => setError(await connection.requestRematch())}>
          Play again
        </button>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  const aiNote = room.ai?.error && <p className="banner warning">{room.ai.error}</p>;
  const errorNote = error && <p className="error">{error}</p>;

  if (game.phase === "clue" && game.clueGiver === null) {
    return (
      <div className="panel turn">
        {aiNote}
        <h2>Who has a good clue?</h2>
        <p className="muted">
          Whoever thinks of one first starts. Link as many 🌸 flowers on your side as you safely can, and stay far from your 🍄.
        </p>
        <ClueForm game={game} />
        <p className="or">
          or{" "}
          <button type="button" onClick={() => send({ type: "pass" })}>
            Let {partner.name} start
          </button>
        </p>
        {errorNote}
      </div>
    );
  }

  if (game.phase === "clue" && game.clueGiver === game.you) {
    return (
      <div className="panel turn">
        {aiNote}
        <h2>Your clue</h2>
        <p className="muted">
          Link as many 🌸 flowers on your side as you safely can. Stay far from your 🍄.
          {game.partnerDone && ` All of ${partner.name}'s flowers have bloomed, so you give every clue from now on.`}
        </p>
        <ClueForm game={game} />
        {errorNote}
      </div>
    );
  }

  if (game.phase === "guess" && game.clueGiver !== game.you && game.clue) {
    return (
      <div className="panel turn">
        {aiNote}
        <h2 className="clue">
          <span className="clue-word">{game.clue.word}</span> <span className="clue-count">{game.clue.count}</span>
        </h2>
        <p>
          Pick the cards you think are 🌸 flowers on <strong>{partner.name}'s</strong> side.{" "}
          {game.guessesLeft === null
            ? "Keep going while you find flowers; a weed ends the day."
            : `You may pick ${game.guessesLeft} more today.`}
        </p>
        <button type="button" disabled={game.guessesMade === 0} onClick={() => send({ type: "endGuessing" })}>
          Stop for today
        </button>
        {errorNote}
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
        <span className="pulse" aria-hidden="true">🌱</span> {partner.Name} {doing}…
      </p>
    </div>
  );
}
