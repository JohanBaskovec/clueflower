import { type GameMode, type Language, LANGUAGE_NAMES, LANGUAGES, type Problem } from "@clueflower/shared";
import { useState } from "react";
import { createRoom } from "../api.js";
import { useI18n } from "../i18n/I18nContext.js";
import { getPlayerId } from "../player.js";

interface Props {
  onEnterRoom: (roomId: string) => void;
}

export function Home({ onEnterRoom }: Props) {
  const { lang, t, describe } = useI18n();
  // The game's words: chosen per room, starting from the interface language.
  const [words, setWords] = useState<Language>(lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);

  async function start(mode: GameMode) {
    setBusy(true);
    setError(null);
    const res = await createRoom({ mode, language: words, playerId: getPlayerId() });
    setBusy(false);
    if (res.ok) onEnterRoom(res.data.roomId);
    else setError(res.error);
  }

  return (
    <section className="home">
      <h1>{t.home.title}</h1>
      <p className="lead">{t.home.lead}</p>

      <fieldset className="choice-picker">
        <legend>{t.home.wordsLegend}</legend>
        {LANGUAGES.map((l) => (
          <label key={l} className={words === l ? "selected" : ""} lang={l}>
            <input type="radio" name="words" value={l} checked={words === l} onChange={() => setWords(l)} />
            {LANGUAGE_NAMES[l]}
          </label>
        ))}
        <p className="muted hint">{t.home.wordsHint}</p>
      </fieldset>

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
