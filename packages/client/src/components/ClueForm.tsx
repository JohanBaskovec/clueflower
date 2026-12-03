import { type GameView, type Problem, validateClue } from "@clueflower/shared";
import { type FormEvent, useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import { useI18n } from "../i18n/I18nContext.js";

/** The clue word is typed; its number is the flowers tapped on the board (`targets`). */
export function ClueForm({ game, targets }: { game: GameView; targets: readonly number[] }) {
  const connection = useConnection();
  const { t, describe } = useI18n();
  const remaining = game.yourFlowersLeft;
  const [word, setWord] = useState("");
  const [error, setError] = useState<Problem | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clue = { word: word.trim(), count: targets.length };
    const problem = targets.length === 0 ? { code: "clueNoTargets" as const } : validateClue(game.cards, remaining, clue);
    if (problem) return setError(problem);
    setSending(true);
    const serverError = await connection.sendAction({ type: "giveClue", word: clue.word, targets: [...targets] });
    setSending(false);
    setError(serverError);
    if (!serverError) setWord("");
  }

  return (
    <form className="clue-form" onSubmit={submit}>
      <label>
        {t.clueForm.clue}
        <input
          value={word}
          onChange={(e) => setWord(e.target.value)}
          placeholder={t.clueForm.placeholder}
          lang={game.language}
          autoComplete="off"
          autoFocus
        />
      </label>
      <p className="clue-targets" aria-live="polite">
        {targets.length === 0 ? (
          <span className="muted">{t.clueForm.tapFlowers}</span>
        ) : (
          <>
            <span className="muted">{t.clueForm.for}</span>{" "}
            <strong lang={game.language}>
              {t.clueForm.targets(targets.map((i) => game.cards[i]?.word ?? "").join(", "), targets.length)}
            </strong>
          </>
        )}
      </p>
      <button type="submit" className="primary" disabled={sending || !word.trim() || targets.length === 0}>
        {t.clueForm.give}
      </button>
      {error && <p className="error">{describe(error)}</p>}
    </form>
  );
}
