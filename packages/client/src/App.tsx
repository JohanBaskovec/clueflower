import { useEffect, useState } from "react";
import { Home } from "./components/Home.js";
import { RoomScreen } from "./components/RoomScreen.js";

function roomFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get("room");
}

export function App() {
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
