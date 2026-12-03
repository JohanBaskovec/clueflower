import { LANGUAGE_NAMES, type RoomView } from "@clueflower/shared";
import { useState } from "react";
import { useI18n } from "../i18n/I18nContext.js";

export function WaitingRoom({ room }: { room: RoomView }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${window.location.pathname}?room=${room.roomId}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="panel waiting">
      <h2>{t.waiting.title}</h2>
      <p>{t.waiting.body}</p>
      <div className="share">
        <code>{link}</code>
        <button type="button" onClick={copy}>{copied ? t.waiting.copied : t.waiting.copy}</button>
      </div>
      <p className="muted">
        {t.waiting.code}: <strong>{room.roomId}</strong> · {t.waiting.words(LANGUAGE_NAMES[room.language])}
      </p>
    </div>
  );
}
