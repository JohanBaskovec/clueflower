import {
  cleanNickname,
  type Language,
  LANGUAGE_NAMES,
  LANGUAGES,
  NICKNAME_MAX,
  type Problem,
  type RoomView,
} from "@clueflower/shared";
import { useEffect, useRef, useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import { useI18n } from "../i18n/I18nContext.js";
import { nameOf, partnerSeat } from "../names.js";
import { saveGameLanguage, saveNickname, savedNickname } from "../prefs.js";

/**
 * Before each game: everyone picks a nickname, the host sets up the game
 * (its language, for now), the other Gardener says they are ready, and the
 * host starts.
 */
export function Lobby({ room }: { room: RoomView }) {
  const connection = useConnection();
  const { t, describe } = useI18n();
  const me = room.seats.find((s) => s.seat === room.you.seat)!;
  const partner = room.seats.find((s) => s.seat === partnerSeat(room))!;
  const isHost = room.you.seat === room.host;
  const [nickname, setNickname] = useState(me.nickname ?? savedNickname());
  const [error, setError] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const clean = cleanNickname(nickname);

  // Tell the room the nickname saved from earlier games, once.
  const sentSaved = useRef(false);
  useEffect(() => {
    if (sentSaved.current || me.nickname || !clean) return;
    sentSaved.current = true;
    void connection.setProfile(clean, false);
  }, [connection, me.nickname, clean]);

  async function run(...steps: (() => Promise<Problem | null>)[]) {
    setBusy(true);
    let problem: Problem | null = null;
    for (const step of steps) {
      problem = await step();
      if (problem) break;
    }
    setBusy(false);
    setError(problem);
  }

  const syncNickname = () => (clean !== (me.nickname ?? "") ? connection.setProfile(clean, me.ready) : Promise.resolve(null));

  function changeLanguage(language: Language) {
    saveGameLanguage(language);
    void run(() => connection.setup(language));
  }

  const partnerReady = partner.isAi || (partner.occupied && partner.connected && partner.ready);
  const partnerNameNow = nameOf(room, partner.seat, t);
  const link = `${window.location.origin}${window.location.pathname}?room=${room.roomId}`;

  return (
    <div className="panel lobby">
      <h2>{t.lobby.title}</h2>

      {room.mode === "duo" && <InviteLink link={link} roomId={room.roomId} />}

      <h3>{t.lobby.gardeners}</h3>
      <ul className="gardeners">
        {room.seats.map((seat) => {
          const name = seat.isAi || seat.nickname ? nameOf(room, seat.seat, t).Name : null;
          const status = seat.isAi
            ? t.lobby.ready
            : !seat.occupied
              ? null
              : !seat.connected
                ? t.lobby.away
                : seat.seat === room.host
                  ? t.lobby.host
                  : seat.ready
                    ? t.lobby.ready
                    : t.lobby.notReady;
          return (
            <li key={seat.seat} className={seat.ready || seat.isAi ? "is-ready" : ""}>
              <span className="gardener-name">
                {!seat.occupied ? (
                  <span className="muted">{t.lobby.emptySeat}</span>
                ) : (
                  (name ?? <span className="muted">{t.lobby.noNickname}</span>)
                )}
                {seat.seat === room.you.seat && <span className="muted"> ({t.lobby.you})</span>}
              </span>
              {status && <span className="gardener-status">{(seat.ready || seat.isAi) && "✓ "}{status}</span>}
            </li>
          );
        })}
      </ul>

      <h3>{t.lobby.setup}</h3>
      {isHost ? (
        <fieldset className="choice-picker">
          <legend>{t.lobby.words}</legend>
          {LANGUAGES.map((l) => (
            <label key={l} className={room.language === l ? "selected" : ""} lang={l}>
              <input
                type="radio"
                name="words"
                value={l}
                checked={room.language === l}
                disabled={busy}
                onChange={() => changeLanguage(l)}
              />
              {LANGUAGE_NAMES[l]}
            </label>
          ))}
          <p className="muted hint">{t.lobby.wordsHint}</p>
        </fieldset>
      ) : (
        <p lang={room.language}>{t.lobby.wordsChosen(LANGUAGE_NAMES[room.language])}</p>
      )}

      <div className="nickname-row">
        <label>
          {t.lobby.nickname}
          <input
            value={nickname}
            maxLength={NICKNAME_MAX}
            placeholder={t.lobby.nicknamePlaceholder}
            autoComplete="nickname"
            disabled={me.ready}
            onChange={(e) => {
              setNickname(e.target.value);
              saveNickname(cleanNickname(e.target.value));
            }}
            onBlur={() => void run(syncNickname)}
          />
        </label>
        {isHost ? (
          <button
            type="button"
            className="primary"
            disabled={busy || !clean || !partnerReady}
            onClick={() => run(syncNickname, () => connection.start())}
          >
            {t.lobby.start}
          </button>
        ) : (
          <button
            type="button"
            className={me.ready ? "" : "primary"}
            disabled={busy || !clean}
            onClick={() => run(() => connection.setProfile(clean, !me.ready))}
          >
            {me.ready ? t.lobby.notReadyButton : t.lobby.readyButton}
          </button>
        )}
      </div>

      <p className="muted lobby-hint">
        {!clean
          ? t.lobby.needNickname
          : isHost
            ? !partner.occupied
              ? t.lobby.waitJoin
              : !partnerReady
                ? t.lobby.waitReady(partnerNameNow)
                : null
            : me.ready
              ? `${t.lobby.youAreReady} ${t.lobby.waitHost(nameOf(room, room.host, t))}`
              : null}
      </p>
      {error && <p className="error">{describe(error)}</p>}
    </div>
  );
}

function InviteLink({ link, roomId }: { link: string; roomId: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <>
      <p>{t.lobby.invite}</p>
      <div className="share">
        <code>{link}</code>
        <button type="button" onClick={copy}>{copied ? t.lobby.copied : t.lobby.copy}</button>
      </div>
      <p className="muted">
        {t.lobby.code}: <strong>{roomId}</strong>
      </p>
    </>
  );
}
