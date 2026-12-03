import type { GameEvent, GameView, RoomView } from "@clueflower/shared";
import type { Messages, Name } from "../i18n/messages.js";
import { useI18n } from "../i18n/I18nContext.js";
import { partnerName } from "../names.js";

function describe(event: GameEvent, you: RoomView["you"]["seat"], partner: Name, t: Messages): string {
  switch (event.type) {
    case "clue":
      return t.log.clue(event.by === you, partner, `${event.clue.word.toUpperCase()} ${event.clue.count}`);
    case "reveal":
      return event.kind === "flower"
        ? t.log.bloomed(event.word)
        : event.kind === "weed"
          ? t.log.weed(event.word, event.side === you, partner)
          : t.log.amanita(event.word, event.side === you, partner);
    case "endGuessing":
      return t.log.stopped(event.by === you, partner);
    case "pass":
      return t.log.passed(event.by === you, partner);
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
  const partner = partnerName(room, t);
  return (
    <details className="garden-log" open>
      <summary>{t.log.title}</summary>
      <ol>
        {game.log.map((event, i) => (
          <li key={i} className={event.type}>
            <span className="day">
              {t.log.day} {event.day}
            </span>{" "}
            {describe(event, room.you.seat, partner, t)}
          </li>
        ))}
      </ol>
    </details>
  );
}
