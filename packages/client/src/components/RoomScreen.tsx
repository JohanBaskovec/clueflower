import type { RoomView } from "@clueflower/shared";
import { useEffect, useState } from "react";
import { type ConnectionStatus, RoomConnection } from "../connection.js";
import { ConnectionContext } from "../ConnectionContext.js";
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
  const [fatal, setFatal] = useState<string | null>(null);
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
        <p className="error">{fatal}</p>
        <button type="button" onClick={onLeave}>Back to the gate</button>
      </section>
    );
  }
  if (!room || !connection) return <p className="muted">Opening the garden gate…</p>;

  const { game } = room;
  return (
    <ConnectionContext.Provider value={connection}>
      <section className="room">
        {status === "reconnecting" && <p className="banner warning">Reconnecting…</p>}
        {!game ? (
          <WaitingRoom room={room} />
        ) : (
          <>
            <StatusBar room={room} game={game} />
            <Board game={game} partner={partnerName(room).name} />
            <TurnPanel room={room} game={game} />
            <GardenLog room={room} game={game} />
          </>
        )}
      </section>
    </ConnectionContext.Provider>
  );
}
