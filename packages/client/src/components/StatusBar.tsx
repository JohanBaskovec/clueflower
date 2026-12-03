import { type GameView, type RoomView, totalFlowers, totalFlowersLeft } from "@clueflower/shared";
import { partnerName } from "../names.js";

export function StatusBar({ room, game }: { room: RoomView; game: GameView }) {
  const total = totalFlowers(game.rules);
  const found = total - totalFlowersLeft(game);
  const partner = room.seats.find((s) => s.seat !== room.you.seat);

  return (
    <div className="status-bar">
      {game.phase === "suddenDeath" ? (
        <strong className="sudden-death-tag">🌙 Sudden death</strong>
      ) : (
        <span>
          Day <strong>{Math.min(game.day, game.rules.days)}</strong> of {game.rules.days}
        </span>
      )}
      <span>
        🌸 <strong>{found}</strong> / {total} bloomed
      </span>
      <span className="muted">Your side: {game.yourFlowersLeft} left</span>
      {game.rules.hitPoints > 1 && (
        <span aria-label={`${game.hitPoints} hit points`}>
          {"❤️".repeat(game.hitPoints)}
          <span className="muted">{"🤍".repeat(game.rules.hitPoints - game.hitPoints)}</span>
        </span>
      )}
      <span className="muted">
        With {partnerName(room).name}
        {partner && !partner.connected && " (away)"}
      </span>
    </div>
  );
}
