import { flowersRemaining, type GameView, type RoomView } from "@clueflower/shared";

export function StatusBar({ room, game }: { room: RoomView; game: GameView }) {
  const found = game.rules.flowers - flowersRemaining(game);
  const partner = room.seats.find((s) => s.role !== room.you.role);
  const partnerName = partner?.isAi
    ? room.ai?.kind === "claude"
      ? "Claude"
      : "Practice bot"
    : "Your partner";

  return (
    <div className="status-bar">
      <span>
        Day <strong>{Math.min(game.day, game.rules.days)}</strong> of {game.rules.days}
      </span>
      <span>
        🌸 <strong>{found}</strong> / {game.rules.flowers} bloomed
      </span>
      {game.rules.hitPoints > 1 && (
        <span aria-label={`${game.hitPoints} hit points`}>
          {"❤️".repeat(game.hitPoints)}
          <span className="muted">{"🤍".repeat(game.rules.hitPoints - game.hitPoints)}</span>
        </span>
      )}
      <span className="muted">
        You: {game.role === "clueGiver" ? "Clue Giver" : "Seeker"} · {partnerName}
        {partner && !partner.connected && " (away)"}
      </span>
    </div>
  );
}
