import type { GameMode } from "@clueflower/shared";
import { useState } from "react";
import { createRoom } from "../api.js";
import { getPlayerId } from "../player.js";

interface Props {
  onEnterRoom: (roomId: string) => void;
}

export function Home({ onEnterRoom }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(mode: GameMode) {
    setBusy(true);
    setError(null);
    const res = await createRoom({ mode, playerId: getPlayerId() });
    setBusy(false);
    if (res.ok) onEnterRoom(res.data.roomId);
    else setError(res.error);
  }

  return (
    <section className="home">
      <h1>Grow a garden with one-word clues</h1>
      <p className="lead">
        You and your partner each see a different side of the garden key. Take turns giving one-word clues
        that lead the other to your flowers. Find all 15 flowers in 9 days, and never pick an Amanita.
      </p>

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
          <li>Each Gardener sees 25 words and their own side of the key: 9 🌸 flowers, 13 🌿 weeds and 3 🍄 Amanitas.</li>
          <li>The two sides overlap: 3 flowers are flowers for both of you, and one Amanita is deadly for both. A flower on your side can be an Amanita on your partner's.</li>
          <li>Whoever has a good clue first starts. A clue is one word and a number, like <em>petal 3</em>, pointing to flowers on your side.</li>
          <li>Your partner picks cards one at a time, judged by your side. A flower lets them keep going, a weed ends the day, an Amanita loses the game.</li>
          <li>Then it's their turn to give a clue. Find all 15 flowers before the 9 days are over.</li>
          <li>🌙 Flowers left after day 9? Sudden death: no more clues, each of you picks the other's last flowers, and any miss loses.</li>
        </ul>
      </details>
    </section>
  );
}
