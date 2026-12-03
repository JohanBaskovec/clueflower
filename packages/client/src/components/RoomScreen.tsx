import { canPickNow, type GameView, type Problem, type RoomView } from "@clueflower/shared";
import { useEffect, useState } from "react";
import { type ConnectionStatus, RoomConnection } from "../connection.js";
import { ConnectionContext } from "../ConnectionContext.js";
import { useI18n } from "../i18n/I18nContext.js";
import { partnerName } from "../names.js";
import { getPlayerId } from "../player.js";
import { Board, type BoardMode, canTap } from "./Board.js";
import { GardenLog } from "./GardenLog.js";
import { Lobby } from "./Lobby.js";
import { StatusBar } from "./StatusBar.js";
import { TurnPanel } from "./TurnPanel.js";

interface Props {
  roomId: string;
  onLeave: () => void;
}

export function RoomScreen({ roomId, onLeave }: Props) {
  const [room, setRoom] = useState<RoomView | null>(null);
  const { t, describe } = useI18n();
  const [fatal, setFatal] = useState<Problem | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [connection, setConnection] = useState<RoomConnection | null>(null);

  useEffect(() => {
    const conn = new RoomConnection(roomId, getPlayerId(), {
      onRoom: setRoom,
      onStatus: setStatus,
      onFatal: setFatal,
    });
    setConnection(conn);
    conn.connect();
    return () => conn.close();
  }, [roomId]);

  if (fatal) {
    return (
      <section className="panel">
        <p className="error">{describe(fatal)}</p>
        <button type="button" onClick={onLeave}>{t.room.back}</button>
      </section>
    );
  }
  if (!room || !connection) return <p className="muted">{t.room.opening}</p>;

  const { game } = room;
  return (
    <ConnectionContext.Provider value={connection}>
      <section className="room">
        {status === "reconnecting" && <p className="banner warning">{t.room.reconnecting}</p>}
        {game ? <GameScreen room={room} game={game} /> : <Lobby room={room} />}
      </section>
    </ConnectionContext.Provider>
  );
}

/** What tapping a card does for you right now. */
function boardMode(game: GameView): BoardMode {
  const yourClue = game.phase === "clue" && (game.clueGiver === null || game.clueGiver === game.you);
  if (yourClue && game.yourFlowersLeft > 0) return "target";
  return canPickNow(game) ? "pick" : "none";
}

function GameScreen({ room, game }: { room: RoomView; game: GameView }) {
  const { t } = useI18n();
  const mode = boardMode(game);
  // Marks (clue targets or maybes) last for one turn of one kind.
  const turn = `${game.day}|${game.phase}|${game.clueGiver}|${mode}`;
  const [selection, setSelection] = useState<{ turn: string; cards: number[] }>({ turn: "", cards: [] });
  const marked = (selection.turn === turn ? selection.cards : []).filter((i) => {
    const card = game.cards[i];
    return card !== undefined && canTap(card, mode);
  });
  const toggle = (index: number) =>
    setSelection({
      turn,
      cards: marked.includes(index) ? marked.filter((i) => i !== index) : [...marked, index],
    });

  return (
    <>
      <StatusBar room={room} game={game} />
      <Board game={game} partner={partnerName(room, t)} mode={mode} marked={marked} onToggle={toggle} />
      <TurnPanel room={room} game={game} targets={mode === "target" ? marked : []} />
      <GardenLog room={room} game={game} />
    </>
  );
}
