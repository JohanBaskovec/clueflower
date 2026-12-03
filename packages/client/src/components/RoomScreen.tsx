import { canPickNow, type GameView, type Problem, type RoomView } from "@clueflower/shared";
import { useEffect, useRef, useState } from "react";
import { type ConnectionStatus, RoomConnection } from "../connection.js";
import { ConnectionContext, useConnection } from "../ConnectionContext.js";
import { useI18n } from "../i18n/I18nContext.js";
import { partnerName } from "../names.js";
import { getPlayerId } from "../player.js";
import { Board, type BoardMode, canTap } from "./Board.js";
import type { ClueDraft } from "./ClueForm.js";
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
  if (canPickNow(game)) return "pick";
  // Your clue, or the next one while your partner plays: choose its flowers.
  const clueDays = game.phase === "clue" || game.phase === "guess";
  return clueDays && game.yourFlowersLeft > 0 ? "target" : "none";
}

/** Whether you may send a clue now (otherwise a clue being written is a draft). */
function yourClueTurn(game: GameView): boolean {
  return game.phase === "clue" && (game.clueGiver === null || game.clueGiver === game.you);
}

function GameScreen({ room, game }: { room: RoomView; game: GameView }) {
  const { t } = useI18n();
  const connection = useConnection();
  const mode = boardMode(game);
  const tappable = (i: number) => canTap(game, i, mode);

  // The clue being written: kept from turn to turn until it is given, so it
  // can be prepared while the partner plays. Bloomed cards drop out of it.
  const [draft, setDraft] = useState<{ word: string; targets: number[] }>({ word: "", targets: [] });
  const targets = draft.targets.filter((i) => canTap(game, i, "target"));

  // Maybes last for one turn, and the partner sees them live.
  const turn = `${game.day}|${game.phase}|${game.clueGiver}`;
  const [maybes, setMaybes] = useState<{ turn: string; cards: number[] }>({ turn: "", cards: [] });
  const marked = mode === "pick" ? (maybes.turn === turn ? maybes.cards : []).filter(tappable) : [];
  const markedNow = useRef(marked);
  markedNow.current = marked;
  const marksKey = mode === "pick" ? `${turn}|${marked.join(",")}` : null;
  useEffect(() => {
    if (marksKey !== null) void connection.setMarks(markedNow.current);
  }, [connection, marksKey]);

  const toggle = (index: number) => {
    if (mode === "pick") {
      setMaybes({ turn, cards: marked.includes(index) ? marked.filter((i) => i !== index) : [...marked, index] });
    } else if (mode === "target") {
      setDraft({ ...draft, targets: targets.includes(index) ? targets.filter((i) => i !== index) : [...targets, index] });
    }
  };

  const clue: ClueDraft = {
    word: draft.word,
    setWord: (word: string) => setDraft((d) => ({ ...d, word })),
    targets,
    canSend: yourClueTurn(game),
    onSent: () => setDraft({ word: "", targets: [] }),
  };

  return (
    <>
      <StatusBar room={room} game={game} />
      <Board
        game={game}
        partner={partnerName(room, t)}
        mode={mode}
        marked={mode === "target" ? targets : marked}
        partnerMarks={room.partnerMarks ?? []}
        onToggle={toggle}
      />
      <TurnPanel room={room} game={game} clue={mode === "target" ? clue : null} />
      <GardenLog room={room} game={game} />
    </>
  );
}
