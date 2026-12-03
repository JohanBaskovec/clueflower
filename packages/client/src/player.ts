const KEY = "clueflower.playerId";
let memoryId: string | null = null;

/** A stable anonymous id, so a refresh rejoins the same seat. */
export function getPlayerId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    // Storage blocked (private window, previews): keep an id for this tab only.
    memoryId ??= crypto.randomUUID();
    return memoryId;
  }
}
