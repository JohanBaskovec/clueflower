import type { GameEvent, GameView } from "@clueflower/shared";
import { KIND_ICON } from "./Board.js";

function describe(event: GameEvent): string {
  switch (event.type) {
    case "clue":
      return `Clue: ${event.clue.word.toUpperCase()} ${event.clue.count}`;
    case "reveal":
      return event.kind === "flower"
        ? `${KIND_ICON.flower} ${event.word} bloomed`
        : event.kind === "weed"
          ? `${KIND_ICON.weed} ${event.word} was a weed`
          : `${KIND_ICON.amanita} ${event.word} was the Amanita!`;
    case "endGuessing":
      return "The Seeker rested for the day";
    case "won":
      return "🌼 Every flower bloomed";
    case "lost":
      return event.reason === "amanita" ? "The garden was poisoned" : "The season ended";
  }
}

export function GardenLog({ game }: { game: GameView }) {
  if (game.log.length === 0) return null;
  return (
    <details className="garden-log" open>
      <summary>Garden journal</summary>
      <ol>
        {game.log.map((event, i) => (
          <li key={i} className={event.type}>
            <span className="day">Day {event.day}</span> {describe(event)}
          </li>
        ))}
      </ol>
    </details>
  );
}
