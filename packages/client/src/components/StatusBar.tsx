import { type GameView, LANGUAGE_NAMES, type RoomView, totalFlowers, totalFlowersLeft } from "@clueflower/shared";
import { useI18n } from "../i18n/I18nContext.js";
import { partnerName } from "../names.js";

export function StatusBar({ room, game }: { room: RoomView; game: GameView }) {
  const { t } = useI18n();
  const total = totalFlowers(game.rules);
  const found = total - totalFlowersLeft(game);
  const partner = room.seats.find((s) => s.seat !== room.you.seat);

  return (
    <div className="status-bar">
      {game.phase === "suddenDeath" ? (
        <strong className="sudden-death-tag">{t.status.suddenDeath}</strong>
      ) : (
        <span>
          {t.status.day} <strong>{Math.min(game.day, game.rules.days)}</strong> {t.status.of} {game.rules.days}
        </span>
      )}
      <span>
        🌸 <strong>{found}</strong> / {total} {t.status.bloomed}
      </span>
      <span className="muted">{t.status.yourSideLeft(game.yourFlowersLeft)}</span>
      {game.rules.hitPoints > 1 && (
        <span aria-label={t.status.hitPoints(game.hitPoints)}>
          {"❤️".repeat(game.hitPoints)}
          <span className="muted">{"🤍".repeat(game.rules.hitPoints - game.hitPoints)}</span>
        </span>
      )}
      <span className="muted">
        {t.status.with(partnerName(room, t))}
        {partner && !partner.connected && t.status.away}
      </span>
      <span className="muted" lang={game.language}>
        {t.status.words(LANGUAGE_NAMES[game.language])}
      </span>
    </div>
  );
}
