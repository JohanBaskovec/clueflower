import { LANGUAGES } from "@clueflower/shared";
import { useEffect, useState } from "react";
import { Home } from "./components/Home.js";
import { RoomScreen } from "./components/RoomScreen.js";
import { I18nProvider, useI18n } from "./i18n/I18nContext.js";

function roomFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get("room");
}

/** Interface language only: it never changes the words of a game. */
function LanguageSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="language-switch" role="group" aria-label={t.languageSwitch}>
      {LANGUAGES.map((l) => (
        <button key={l} type="button" aria-pressed={lang === l} lang={l} onClick={() => setLang(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

function Shell() {
  const [roomId, setRoomId] = useState<string | null>(roomFromUrl);

  useEffect(() => {
    const onPop = () => setRoomId(roomFromUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const goTo = (id: string | null) => {
    const url = id ? `?room=${encodeURIComponent(id)}` : window.location.pathname;
    window.history.pushState(null, "", url);
    setRoomId(id);
  };

  return (
    <div className="app">
      <header className="app-header">
        <button type="button" className="logo" onClick={() => goTo(null)}>
          <span aria-hidden="true">🌸</span> Clueflower
        </button>
        <LanguageSwitch />
      </header>
      <main>
        {roomId ? (
          <RoomScreen key={roomId} roomId={roomId} onLeave={() => goTo(null)} />
        ) : (
          <Home onEnterRoom={goTo} />
        )}
      </main>
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <Shell />
    </I18nProvider>
  );
}
