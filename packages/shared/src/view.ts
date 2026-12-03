import { flowersLeftFor, ruledOutForPartner } from "./game.js";
import { type CardKind, type GameState, partnerOf, type Seat } from "./types.js";

export interface CardView {
  word: string;
  /** Your side of the key: what your partner should find when you give a clue. */
  yours: CardKind;
  /** Your partner's side: null until it is revealed or the game ends. */
  theirs: CardKind | null;
  /** Picked while you gave the clue (its kind on your side is known to both). */
  pickedForYou: boolean;
  /** Picked while your partner gave the clue. */
  pickedForThem: boolean;
  bloomed: boolean;
}

/** What one Gardener is allowed to see. Safe to send to that player's browser. */
export interface GameView extends Omit<GameState, "cards"> {
  you: Seat;
  cards: CardView[];
  /** Your own flowers still to find (the most your clue's number can be). */
  yourFlowersLeft: number;
  /** Your partner's flowers still to find (players may tell each other this). */
  partnerFlowersLeft: number;
  /** All of your partner's flowers have bloomed, so you give every clue. */
  partnerDone: boolean;
}

export function isGameOver(game: { phase: GameState["phase"] }): boolean {
  return game.phase === "won" || game.phase === "lost";
}

/**
 * A Gardener sees their own side of the key, plus whatever picks have
 * revealed of their partner's side. The partner's unrevealed kinds never
 * leave the server while the game runs. Once it ends, both sides are shown.
 */
export function viewFor(state: GameState, seat: Seat): GameView {
  const partner = partnerOf(seat);
  const over = isGameOver(state);
  const { cards, ...rest } = state;
  const visible = JSON.parse(JSON.stringify(rest)) as Omit<GameState, "cards">;
  // What the partner's clues were meant for stays secret until the end.
  if (!over) {
    for (const event of visible.log) {
      if (event.type === "clue" && event.by !== seat) delete event.targets;
    }
  }
  return {
    ...visible,
    you: seat,
    cards: cards.map((card) => ({
      word: card.word,
      yours: card.key[seat],
      theirs: over || card.revealed[partner] ? card.key[partner] : null,
      pickedForYou: card.revealed[seat],
      pickedForThem: card.revealed[partner],
      bloomed: card.bloomed,
    })),
    yourFlowersLeft: flowersLeftFor(state, seat),
    partnerFlowersLeft: flowersLeftFor(state, partner),
    partnerDone: flowersLeftFor(state, partner) === 0,
  };
}

/** Whether this Gardener may pick a card now (a view-side `canPick`). */
export function canPickNow(view: GameView): boolean {
  if (view.phase === "guess") return view.clueGiver !== null && view.clueGiver !== view.you;
  if (view.phase === "suddenDeath") return view.partnerFlowersLeft > 0;
  return false;
}

/**
 * Your Amanitas or weeds that cannot be your partner's flower any more,
 * because all of those that were have been found (see `ruledOutForPartner`).
 */
export function isRuledOut(view: GameView, index: number): boolean {
  return ruledOutForPartner(
    view.rules,
    view.cards.map((c) => ({ own: c.yours, bloomed: c.bloomed, partnerFlower: c.pickedForThem && c.theirs === "flower" })),
    index,
  );
}

/**
 * Whether you may pick this card when you pick: every pick is for your
 * partner, so it must not have bloomed, been picked for them already, or be
 * ruled out.
 */
export function canPickCard(view: GameView, index: number): boolean {
  const card = view.cards[index];
  return card !== undefined && !card.bloomed && !card.pickedForThem && !isRuledOut(view, index);
}
