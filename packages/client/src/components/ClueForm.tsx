import { type GameView, type Problem, validateClue } from "@clueflower/shared";
import { type FormEvent, useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import { useI18n } from "../i18n/I18nContext.js";

export function ClueForm({ game }: { game: GameView }) {
  const connection = useConnection();
  const { t, describe } = useI18n();
  const remaining = game.yourFlowersLeft;
  const [word, setWord] = useState("");
  const [chosenCount, setCount] = useState(2);
  const count = Math.max(1, Math.min(chosenCount, remaining));
  const [error, setError] = useState<Problem | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clue = { word: word.trim(), count };
    const problem = validateClue(game.cards, remaining, clue);
    if (problem) return setError(problem);
    setSending(true);
    const serverError = await connection.sendAction({ type: "giveClue", ...clue });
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
      <label>
        {t.clueForm.for}
        <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
          {Array.from({ length: remaining }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </label>
      <button type="submit" className="primary" disabled={sending || !word.trim()}>
        {t.clueForm.give}
      </button>
      {error && <p className="error">{describe(error)}</p>}
    </form>
  );
}
