import type { GameMode, Role } from "@clueflower/shared";
import { useState } from "react";
import { getPlayerId } from "../player.js";
import { socket } from "../socket.js";

interface Props {
  onEnterRoom: (roomId: string) => void;
}

const ROLE_LABEL: Record<Role, string> = {
  clueGiver: "I give the clues",
  seeker: "I find the flowers",
};

export function Home({ onEnterRoom }: Props) {
  const [role, setRole] = useState<Role>("seeker");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(mode: GameMode) {
    setBusy(true);
    setError(null);
    try {
      const res = await socket.timeout(5000).emitWithAck("room:create", {
        mode,
        role,
        playerId: getPlayerId(),
      });
      if (res.ok) onEnterRoom(res.data.roomId);
      else setError(res.error);
    } catch {
      setError("The garden server is not answering. Is it running?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="home">
      <h1>Grow a garden with one-word clues</h1>
      <p className="lead">
        One Gardener sees which words hide flowers and gives a clue. The other picks the cards.
        Find every flower before the season ends, and never pick the Amanita.
      </p>

      <fieldset className="role-picker">
        <legend>Your role</legend>
        {(["seeker", "clueGiver"] as const).map((r) => (
          <label key={r} className={role === r ? "selected" : ""}>
            <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} />
            {ROLE_LABEL[r]}
          </label>
        ))}
      </fieldset>

      <div className="mode-buttons">
        <button type="button" className="primary" disabled={busy} onClick={() => start("solo")}>
          Play with Claude
        </button>
        <button type="button" disabled={busy} onClick={() => start("duo")}>
          Play with a friend
        </button>
      </div>
      {error && <p className="error">{error}</p>}

      <details className="how-to">
        <summary>How to play</summary>
        <ul>
          <li>🌸 Flowers: find all of them to win.</li>
          <li>🌿 Weeds: a wrong pick ends the day.</li>
          <li>🍄 Amanita muscaria: picking it loses the game.</li>
          <li>A clue is one word and a number, like <em>petal 3</em>. The Seeker may pick up to the number plus one.</li>
        </ul>
      </details>
    </section>
  );
}
