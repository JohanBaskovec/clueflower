import type { RoomView } from "@clueflower/shared";
import { useState } from "react";

export function WaitingRoom({ room }: { room: RoomView }) {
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
      <h2>Waiting for your fellow Gardener</h2>
      <p>Send them this link. The game starts as soon as they open it.</p>
      <div className="share">
        <code>{link}</code>
        <button type="button" onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
      </div>
      <p className="muted">
        Garden code: <strong>{room.roomId}</strong> · You are the{" "}
        {room.you.role === "clueGiver" ? "Clue Giver" : "Seeker"}.
      </p>
    </div>
  );
}
