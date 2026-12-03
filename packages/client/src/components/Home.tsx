import type { GameMode, Problem } from "@clueflower/shared";
import { useState } from "react";
import { createRoom } from "../api.js";
import { useI18n } from "../i18n/I18nContext.js";
import { getPlayerId } from "../player.js";
import { savedGameLanguage, savedNickname } from "../prefs.js";

interface Props {
  onEnterRoom: (roomId: string) => void;
}

export function Home({ onEnterRoom }: Props) {
  const { lang, t, describe } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);

  async function start(mode: GameMode) {
    setBusy(true);
    setError(null);
    // The host can change the language in the room's lobby; start from the last one used.
    const res = await createRoom({
      mode,
      language: savedGameLanguage(lang),
      playerId: getPlayerId(),
      nickname: savedNickname(),
    });
    setBusy(false);
    if (res.ok) onEnterRoom(res.data.roomId);
    else setError(res.error);
  }

  return (
    <section className="home">
      <h1>{t.home.title}</h1>
      <p className="lead">{t.home.lead}</p>

      <div className="mode-buttons">
        <button type="button" className="primary" disabled={busy} onClick={() => start("solo")}>
          {t.home.playClaude}
        </button>
        <button type="button" disabled={busy} onClick={() => start("duo")}>
          {t.home.playFriend}
        </button>
      </div>
      {error && <p className="error">{describe(error)}</p>}

      <details className="how-to">
        <summary>{t.home.howTo}</summary>
        <ul>
          {t.home.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
