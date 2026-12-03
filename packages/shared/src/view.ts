import { clone } from "./game.js";
import type { CardKind, GameState, Role } from "./types.js";

export interface CardView {
  word: string;
  revealed: boolean;
  /** null when this player may not know what the card hides. */
  kind: CardKind | null;
}

/** What one player is allowed to see. Safe to send to that player's browser. */
export interface GameView extends Omit<GameState, "cards"> {
  role: Role;
  cards: CardView[];
}

export function isGameOver(game: { phase: GameState["phase"] }): boolean {
  return game.phase === "won" || game.phase === "lost";
}

/**
 * The Seeker never receives the kind of an unrevealed card while the game
 * is running. Once it ends, everyone sees the full key.
 */
export function viewFor(state: GameState, role: Role): GameView {
  const showAll = role === "clueGiver" || isGameOver(state);
  return {
    ...clone(state),
    role,
    cards: state.cards.map((card) => ({
      word: card.word,
      revealed: card.revealed,
      kind: showAll || card.revealed ? card.kind : null,
    })),
  };
}
