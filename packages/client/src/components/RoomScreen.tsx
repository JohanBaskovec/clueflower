import type { Problem, RoomView } from "@clueflower/shared";
import { useEffect, useState } from "react";
import { type ConnectionStatus, RoomConnection } from "../connection.js";
import { ConnectionContext } from "../ConnectionContext.js";
import { useI18n } from "../i18n/I18nContext.js";
import { partnerName } from "../names.js";
import { getPlayerId } from "../player.js";
import { Board } from "./Board.js";
import { GardenLog } from "./GardenLog.js";
import { StatusBar } from "./StatusBar.js";
import { TurnPanel } from "./TurnPanel.js";
import { WaitingRoom } from "./WaitingRoom.js";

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
        {!game ? (
          <WaitingRoom room={room} />
        ) : (
          <>
            <StatusBar room={room} game={game} />
            <Board game={game} partner={partnerName(room, t)} />
            <TurnPanel room={room} game={game} />
            <GardenLog room={room} game={game} />
          </>
        )}
      </section>
    </ConnectionContext.Provider>
  );
}
