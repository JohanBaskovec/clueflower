import type { GameView, Problem } from "@clueflower/shared";
import { type FormEvent, useState } from "react";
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
  const { word, targets, canSend } = clue;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    // Players are trusted with their clue word: nothing is checked but the targets.
    if (targets.length === 0) return setError({ code: "clueNoTargets" });
    setSending(true);
    const serverError = await connection.sendAction({ type: "giveClue", word: word.trim(), targets: [...targets] });
    setSending(false);
    setError(serverError);
    if (!serverError) clue.onSent();
  }

  return (
    <form className={`clue-form${canSend ? "" : " draft"}`} onSubmit={submit}>
      {!canSend && <p className="muted draft-note">{t.clueForm.draft}</p>}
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
      {targets.length > 0 && (
        <p className="clue-targets" aria-live="polite">
          <span className="muted">{t.clueForm.for}</span>{" "}
          <strong lang={game.language}>
            {t.clueForm.targets(targets.map((i) => game.cards[i]?.word ?? "").join(", "), targets.length)}
          </strong>
        </p>
      )}
      <button type="submit" className="primary" disabled={!canSend || sending || !word.trim() || targets.length === 0}>
        {t.clueForm.give}
      </button>
      {error && <p className="error">{describe(error)}</p>}
    </form>
  );
}
