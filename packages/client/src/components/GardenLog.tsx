import type { GameEvent, GameView, RoomView } from "@clueflower/shared";
import { partnerOf } from "@clueflower/shared";
import { who } from "../names.js";
import { KIND_ICON } from "./Board.js";

function describe(event: GameEvent, room: RoomView): string {
  switch (event.type) {
    case "clue":
      return `${who(room, event.by).Name}: ${event.clue.word.toUpperCase()} ${event.clue.count}`;
    case "reveal": {
      const side = event.side === room.you.seat ? "your" : `${who(room, event.side).name}'s`;
      return event.kind === "flower"
        ? `${KIND_ICON.flower} ${event.word} bloomed`
        : event.kind === "weed"
          ? `${KIND_ICON.weed} ${event.word} was a weed on ${side} side`
          : `${KIND_ICON.amanita} ${event.word} was an Amanita on ${side} side!`;
    }
    case "endGuessing":
      return `${who(room, event.by).Name} stopped for the day`;
    case "pass":
      return `${who(room, event.by).Name} let ${who(room, partnerOf(event.by)).name} give the first clue`;
    case "suddenDeath":
      return "🌙 Sudden death: no more clues, any miss loses";
    case "won":
      return "🌼 Every flower bloomed";
    case "lost":
      return event.reason === "amanita"
        ? "The garden was poisoned"
        : event.reason === "suddenDeath"
          ? "A weed in sudden death"
          : "The season ended";
  }
}

export function GardenLog({ room, game }: { room: RoomView; game: GameView }) {
  if (game.log.length === 0) return null;
  return (
    <details className="garden-log" open>
      <summary>Garden journal</summary>
      <ol>
        {game.log.map((event, i) => (
          <li key={i} className={event.type}>
            <span className="day">Day {event.day}</span> {describe(event, room)}
          </li>
        ))}
      </ol>
    </details>
  );
}
