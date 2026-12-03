import type { GameView, Problem, RoomView } from "@clueflower/shared";
import { useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import { useI18n } from "../i18n/I18nContext.js";
import { partnerName } from "../names.js";
import { ClueForm } from "./ClueForm.js";

export function TurnPanel({ room, game, targets }: { room: RoomView; game: GameView; targets: readonly number[] }) {
  const connection = useConnection();
  const { t, describe } = useI18n();
  const [error, setError] = useState<Problem | null>(null);
  const partner = partnerName(room, t);
  const send = async (action: Parameters<typeof connection.sendAction>[0]) =>
    setError(await connection.sendAction(action));

  if (game.phase === "won" || game.phase === "lost") {
    const last = game.log.at(-1);
    const message =
      game.phase === "won"
        ? t.turn.won(last?.type === "won" ? last.daysLeft : 0)
        : game.lossReason === "amanita"
          ? t.turn.lostAmanita
          : game.lossReason === "suddenDeath"
            ? t.turn.lostSuddenDeath
            : t.turn.lostOutOfDays;
    return (
      <div className={`panel turn ${game.phase}`}>
        <h2>{message}</h2>
        <p className="muted">{t.turn.bothSidesShown(partner)}</p>
        <button type="button" className="primary" onClick={async () => setError(await connection.toLobby())}>
          {t.turn.playAgain}
        </button>
        {error && <p className="error">{describe(error)}</p>}
      </div>
    );
  }

  const aiNote = room.ai?.error && <p className="banner warning">{describe(room.ai.error)}</p>;
  const errorNote = error && <p className="error">{describe(error)}</p>;

  if (game.phase === "suddenDeath") {
    return (
      <div className="panel turn sudden-death">
        {aiNote}
        <h2>{t.turn.suddenDeathTitle}</h2>
        <p>
          {t.turn.suddenDeathRules} <strong>{t.turn.suddenDeathStakes}</strong>
        </p>
        <p>
          {game.partnerFlowersLeft > 0
            ? t.turn.findPartnerFlowers(game.partnerFlowersLeft, partner)
            : t.turn.foundAllPartnerFlowers(partner)}{" "}
          {game.yourFlowersLeft > 0 ? t.turn.partnerMustFind(game.yourFlowersLeft, partner) : t.turn.allYoursBloomed}
        </p>
        {game.partnerFlowersLeft > 0 && <p className="muted">{t.turn.tapToMark}</p>}
        {room.ai?.thinking && (
          <p className="muted">
            <span className="pulse" aria-hidden="true">🌱</span> {t.turn.choosing(partner)}
          </p>
        )}
        {errorNote}
      </div>
    );
  }

  if (game.phase === "clue" && game.clueGiver === null) {
    return (
      <div className="panel turn">
        {aiNote}
        <h2>{t.turn.firstClueTitle}</h2>
        <p className="muted">{t.turn.clueHint}</p>
        <ClueForm game={game} targets={targets} />
        <p className="or">
          {t.turn.or}{" "}
          <button type="button" onClick={() => send({ type: "pass" })}>
            {t.turn.letStart(partner)}
          </button>
        </p>
        {errorNote}
      </div>
    );
  }

  if (game.phase === "clue" && game.clueGiver === game.you) {
    return (
      <div className="panel turn">
        {aiNote}
        <h2>{t.turn.yourClueTitle}</h2>
        <p className="muted">
          {t.turn.clueHint}
          {game.partnerDone && ` ${t.turn.partnerDone(partner)}`}
        </p>
        <ClueForm game={game} targets={targets} />
        {errorNote}
      </div>
    );
  }

  if (game.phase === "guess" && game.clueGiver !== game.you && game.clue) {
    return (
      <div className="panel turn">
        {aiNote}
        <h2 className="clue">
          <span className="clue-word" lang={game.language}>
            {game.clue.word}
          </span>{" "}
          <span className="clue-count">{game.clue.count}</span>
        </h2>
        <p>
          {t.turn.pickOn(partner)}{" "}
          {game.guessesLeft === null ? t.turn.keepGoing : t.turn.picksLeft(game.guessesLeft)}
        </p>
        <p className="muted">{t.turn.tapToMark}</p>
        <button type="button" disabled={game.guessesMade === 0} onClick={() => send({ type: "endGuessing" })}>
          {t.turn.stop}
        </button>
        {errorNote}
      </div>
    );
  }

  // Partner's move.
  return (
    <div className="panel turn waiting-turn">
      {aiNote}
      <p>
        <span className="pulse" aria-hidden="true">🌱</span>{" "}
        {game.phase === "clue"
          ? t.turn.thinking(partner)
          : t.turn.picking(partner, game.clue?.word ?? "", game.clue?.count ?? 0)}
      </p>
    </div>
  );
}
