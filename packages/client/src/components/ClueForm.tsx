import type { GameView, Problem } from "@clueflower/shared";
import { type FormEvent, useEffect, useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import { useI18n } from "../i18n/I18nContext.js";

/**
 * The clue being written. It outlives the form, so a Gardener can prepare it
 * while their partner plays and give it once it is their turn.
 */
export interface ClueDraft {
  word: string;
  setWord: (word: string) => void;
  /** The flowers tapped on the board: the clue's number is how many. */
  targets: readonly number[];
  /** False while it is not your turn to give a clue: the form is a draft. */
  canSend: boolean;
  onSent: () => void;
}

export function ClueForm({ game, clue }: { game: GameView; clue: ClueDraft }) {
  const connection = useConnection();
  const { t, describe } = useI18n();
  const [error, setError] = useState<Problem | null>(null);
  const [sending, setSending] = useState(false);
  // A clue with no card selected asks "are you sure?" before it is sent.
  const [confirming, setConfirming] = useState(false);
  const { word, targets, canSend } = clue;

  // Changing the word or the cards, or the turn moving on, cancels the question.
  useEffect(() => setConfirming(false), [word, targets.length, canSend]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSend || sending) return;
    if (targets.length === 0 && !confirming) return setConfirming(true);
    void send();
  }

  async function send() {
    // Players are trusted with their clue: it may even point to no card (its number is then 0).
    setConfirming(false);
    setSending(true);
    const serverError = await connection.sendAction({ type: "giveClue", word: word.trim(), targets: [...targets] });
    setSending(false);
    setError(serverError);
    if (!serverError) clue.onSent();
  }

  return (
    <form className={`clue-form${canSend ? "" : " draft"}`} onSubmit={submit}>
      {!canSend && <p className="muted draft-note">{t.clueForm.draft}</p>}
      <div className="clue-row">
        <label>
          {t.clueForm.clue}
          <input
            value={word}
            onChange={(e) => clue.setWord(e.target.value)}
            placeholder={t.clueForm.placeholder}
            lang={game.language}
            autoComplete="off"
            autoFocus={canSend}
          />
        </label>
        <button type="submit" className="primary" disabled={!canSend || sending || !word.trim() || confirming}>
          {t.clueForm.give(targets.length)}
        </button>
      </div>
      {confirming && (
        <div className="banner warning clue-confirm" role="alert">
          <p>{t.clueForm.noCardsWarning}</p>
          <div className="clue-confirm-buttons">
            <button type="button" className="primary" onClick={() => void send()} autoFocus>
              {t.clueForm.noCardsConfirm}
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              {t.clueForm.noCardsCancel}
            </button>
          </div>
        </div>
      )}
      {error && <p className="error">{describe(error)}</p>}
    </form>
  );
}
