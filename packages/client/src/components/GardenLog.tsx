import { type GameEvent, type GameView, isGameOver, partnerOf, type RoomView, type Seat } from "@clueflower/shared";
import type { Messages, Name } from "../i18n/messages.js";
import { useI18n } from "../i18n/I18nContext.js";
import { nameOf } from "../names.js";

function describe(event: GameEvent, game: GameView, name: (seat: Seat) => Name, t: Messages): string {
  switch (event.type) {
    case "clue": {
      // What each clue was meant for, once the game is over.
      const targets =
        isGameOver(game) && event.targets?.length
          ? event.targets.map((i) => game.cards[i]?.word.toLocaleLowerCase(game.language) ?? "").join(", ")
          : null;
      return t.log.clue(name(event.by), `${event.clue.word.toUpperCase()} ${event.clue.count}`, targets);
    }
    case "reveal":
      return event.kind === "flower"
        ? t.log.bloomed(event.word)
        : event.kind === "weed"
          ? t.log.weed(event.word, name(event.side))
          : t.log.amanita(event.word, name(event.side));
    case "endGuessing":
      return t.log.stopped(name(event.by));
    case "pass":
      return t.log.passed(name(event.by), name(partnerOf(event.by)));
    case "suddenDeath":
      return t.log.suddenDeath;
    case "won":
      return t.log.won;
    case "lost":
      return event.reason === "amanita"
        ? t.log.lostAmanita
        : event.reason === "suddenDeath"
          ? t.log.lostSuddenDeath
          : t.log.lostOutOfDays;
  }
}

export function GardenLog({ room, game }: { room: RoomView; game: GameView }) {
  const { t } = useI18n();
  if (game.log.length === 0) return null;
  const name = (seat: Seat) => nameOf(room, seat, t);
  return (
    <details className="garden-log" open>
      <summary>{t.log.title}</summary>
      <ol>
        {game.log.map((event, i) => (
          <li key={i} className={event.type}>
            <span className="day">
              {t.log.day} {event.day}
            </span>{" "}
            {describe(event, game, name, t)}
          </li>
        ))}
      </ol>
    </details>
  );
}
