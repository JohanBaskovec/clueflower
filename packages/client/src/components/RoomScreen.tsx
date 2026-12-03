import type { RoomView } from "@clueflower/shared";
import { useEffect, useState } from "react";
import { getPlayerId } from "../player.js";
import { socket } from "../socket.js";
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
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(socket.connected);

  useEffect(() => {
    const join = async () => {
      try {
        const res = await socket.timeout(5000).emitWithAck("room:join", { roomId, playerId: getPlayerId() });
        if (res.ok) {
          setRoom(res.data);
          setError(null);
        } else {
          setError(res.error);
        }
      } catch {
        setError("The garden server is not answering.");
      }
    };
    const onConnect = () => {
      setConnected(true);
      void join();
    };
    const onDisconnect = () => setConnected(false);

    socket.on("room:update", setRoom);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    // The socket may have connected before this effect ran.
    setConnected(socket.connected);
    if (socket.connected) void join();
    return () => {
      socket.off("room:update", setRoom);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, [roomId]);

  if (error && !room) {
    return (
      <section className="panel">
        <p className="error">{error}</p>
        <button type="button" onClick={onLeave}>Back to the gate</button>
      </section>
    );
  }
  if (!room) return <p className="muted">Opening the garden gate…</p>;

  const { game } = room;
  return (
    <section className="room">
      {!connected && <p className="banner warning">Reconnecting…</p>}
      {!game ? (
        <WaitingRoom room={room} />
      ) : (
        <>
          <StatusBar room={room} game={game} />
          <Board game={game} canPick={game.role === "seeker" && game.phase === "guess"} />
          <TurnPanel room={room} game={game} />
          <GardenLog game={game} />
        </>
      )}
    </section>
  );
}
