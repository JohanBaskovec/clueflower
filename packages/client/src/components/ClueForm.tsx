import { flowersRemaining, type GameView, validateClue } from "@clueflower/shared";
import { type FormEvent, useState } from "react";
import { useConnection } from "../ConnectionContext.js";

export function ClueForm({ game }: { game: GameView }) {
  const connection = useConnection();
  const remaining = flowersRemaining(game);
  const [word, setWord] = useState("");
  const [chosenCount, setCount] = useState(2);
  const count = Math.max(1, Math.min(chosenCount, remaining));
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clue = { word: word.trim(), count };
    const problem = validateClue(game, clue);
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
        Clue
        <input
          value={word}
          onChange={(e) => setWord(e.target.value)}
          placeholder="one word"
          autoComplete="off"
          autoFocus
        />
      </label>
      <label>
        For
        <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
          {Array.from({ length: remaining }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </label>
      <button type="submit" className="primary" disabled={sending || !word.trim()}>
        Give clue
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
