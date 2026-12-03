import {
  type CardView,
  canPickCard,
  type GameView,
  isRuledOut,
  partnerFlowersAmong,
  type Problem,
} from "@clueflower/shared";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { useConnection } from "../ConnectionContext.js";
import type { Messages, Name } from "../i18n/messages.js";
import { useI18n } from "../i18n/I18nContext.js";
import { CardPaper, paperLook } from "./CardPaper.js";

const picture = (name: string) => `/cards/${name}.webp`;

/** One vegetable per flower to find, given to cards in the order they bloom. */
const FLOWER_ART = [
  "beets",
  "butternut",
  "cucumbers",
  "cabbage",
  "tomatoes",
  "carrots",
  "green-beans",
  "peas",
  "zucchini",
  "flower-bed",
  "radishes",
  "peppers",
  "rhubarb",
  "broccoli",
  "leeks",
].map(picture);

/** Weeds found, in turn; used again from the first once all are shown. */
const WEED_ART = ["weeds-1", "weeds-2", "weeds-3", "weeds-4"].map(picture);
const AMANITA_ART = picture("poison-bed");

type CardArt =
  /**
   * The whole card. Found flowers are out of play, so the picture covers the
   * word; an Amanita keeps its word readable on top.
   */
  | { kind: "full"; src: string; showWord: boolean }
  /**
   * A weed stays in play for the other side of the key, so it is drawn by
   * halves: the left half once picked as a weed on your side, the right half
   * on your partner's. Both halves mean nobody can pick it any more.
   */
  | { kind: "weed"; src: string };

/** Card index → picture, following the order in which cards were revealed. */
function artByCard(game: GameView): Map<number, CardArt> {
  const art = new Map<number, CardArt>();
  let flowers = 0;
  let weeds = 0;
  for (const event of game.log) {
    if (event.type !== "reveal") continue;
    const current = art.get(event.index);
    if (event.kind === "flower") {
      const src = FLOWER_ART[flowers++];
      if (src) art.set(event.index, { kind: "full", src, showWord: false });
      else art.delete(event.index);
    } else if (event.kind === "amanita") {
      art.set(event.index, { kind: "full", src: AMANITA_ART, showWord: true });
    } else if (!current) {
      art.set(event.index, { kind: "weed", src: WEED_ART[weeds++ % WEED_ART.length] as string });
    }
  }
  return art;
}

/** The pictures likely to be needed next, so they show at once. */
function nextPictures(game: GameView): string[] {
  const reveals = game.log.filter((e) => e.type === "reveal");
  const flowers = reveals.filter((e) => e.kind === "flower").length;
  const weeds = reveals.filter((e) => e.kind === "weed").length;
  return [...FLOWER_ART.slice(flowers, flowers + 2), WEED_ART[weeds % WEED_ART.length] as string, AMANITA_ART];
}

/**
 * What tapping a card does: "target" while you give a clue (choose the
 * flowers it is for), "pick" while you pick (mark a maybe, then press 👆).
 */
export type BoardMode = "target" | "pick" | "none";

/** Whether a card can be tapped in this mode. */
export function canTap(game: GameView, index: number, mode: BoardMode): boolean {
  const card = game.cards[index];
  if (!card) return false;
  if (mode === "target") return card.yours === "flower" && !card.bloomed;
  if (mode === "pick") return canPickCard(game, index);
  return false;
}

/** While you pick: why a card cannot be picked, or null. Bloomed cards need no telling. */
function whyNotPickable(game: GameView, index: number, t: Messages, partner: Name): string | null {
  const card = game.cards[index];
  if (!card || card.bloomed) return null;
  if (card.pickedForThem && card.theirs) return t.board.whyPicked(t.kinds[card.theirs], partner);
  if (!isRuledOut(game, index)) return null;
  return card.yours === "weed"
    ? t.board.whyWeeds(partnerFlowersAmong(game.rules, "weed") ?? 0, partner)
    : t.board.whyAmanitas(partner);
}

/** Card index → your clues meant for it (the view only has your own targets during a game). */
function yourCluesByCard(game: GameView): Map<number, string[]> {
  const clues = new Map<number, string[]>();
  for (const event of game.log) {
    if (event.type !== "clue" || event.by !== game.you) continue;
    for (const index of event.targets ?? []) clues.set(index, [...(clues.get(index) ?? []), event.clue.word]);
  }
  return clues;
}

interface Props {
  game: GameView;
  partner: Name;
  mode: BoardMode;
  /** Targets of the clue being written, or cards marked as maybe. */
  marked: readonly number[];
  /** Cards your partner has marked as maybes while they pick. */
  partnerMarks: readonly number[];
  onToggle: (index: number) => void;
}

export function Board({ game, partner, mode, marked, partnerMarks, onToggle }: Props) {
  const connection = useConnection();
  const { t, describe } = useI18n();
  const [error, setError] = useState<Problem | null>(null);
  const columns = Math.ceil(Math.sqrt(game.cards.length));
  const art = artByCard(game);
  const clues = yourCluesByCard(game);

  // Load the next pictures in line early, so a card shows its picture as soon as it is revealed.
  const upcoming = nextPictures(game).join(" ");
  useEffect(() => {
    for (const src of upcoming.split(" ")) new Image().src = src;
  }, [upcoming]);

  async function pick(index: number) {
    setError(await connection.sendAction({ type: "guess", index }));
  }

  return (
    <>
      <div
        className={`board mode-${mode}`}
        lang={game.language}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {game.cards.map((card, index) => {
          const tappable = canTap(game, index, mode);
          return (
            <CardTile
              key={`${card.word}-${index}`}
              card={card}
              partner={partner}
              t={t}
              art={art.get(index)}
              clues={clues.get(index) ?? []}
              mode={mode}
              clickable={tappable}
              marked={tappable && marked.includes(index)}
              partnerMarked={!card.bloomed && partnerMarks.includes(index)}
              ruledOut={mode === "pick" && !card.pickedForThem && isRuledOut(game, index)}
              why={mode === "pick" ? whyNotPickable(game, index, t, partner) : null}
              onTap={() => onToggle(index)}
              onPick={() => pick(index)}
            />
          );
        })}
      </div>
      {error && <p className="error">{describe(error)}</p>}
    </>
  );
}

interface CardTileProps {
  card: CardView;
  partner: Name;
  t: Messages;
  /** Picture for a revealed card, if it has one. */
  art: CardArt | undefined;
  /** Your clues meant for this card. */
  clues: string[];
  mode: BoardMode;
  clickable: boolean;
  marked: boolean;
  /** Your partner marked it as a maybe (shown live while they pick). */
  partnerMarked: boolean;
  /** One of your Amanitas or weeds that cannot be your partner's flower any more. */
  ruledOut: boolean;
  /** While you pick: why this card cannot be picked (shown on hover). */
  why: string | null;
  onTap: () => void;
  onPick: () => void;
}

function CardTile({ card, partner, t, art, clues, mode, clickable, marked, partnerMarked, ruledOut, why, onTap, onPick }: CardTileProps) {
  const poisoned =
    (card.pickedForYou && card.yours === "amanita") || (card.pickedForThem && card.theirs === "amanita");
  const classes = ["card", `mine-${card.yours}`];
  if (card.bloomed) classes.push("bloomed");
  else if (poisoned) classes.push("poisoned");
  if (clickable) classes.push("clickable");
  if (marked) classes.push("marked");
  if (partnerMarked) classes.push("partner-marked");
  if (ruledOut) classes.push("ruled-out");
  const full = art?.kind === "full" ? art : null;
  if (full) classes.push("with-art");
  if (full?.showWord) classes.push("show-word");
  // Weed halves: left for your side, right for your partner's, whole card for both.
  const weedYou = !card.bloomed && card.pickedForYou && card.yours === "weed";
  const weedThem = !card.bloomed && card.pickedForThem && card.theirs === "weed";
  const weedHalf =
    art?.kind === "weed" && (weedYou || weedThem) ? (weedYou && weedThem ? "both" : weedYou ? "left" : "right") : null;
  if (weedHalf) classes.push("weed-art");
  if (weedHalf === "both") classes.push("out-of-play");
  // Each card is its own old piece of card paper (words are unique on a board).
  const look = useMemo(() => paperLook(card.word), [card.word]);
  const style = { "--tilt": `${look.tilt.toFixed(2)}deg` } as CSSProperties;
  if (full) style.backgroundImage = `url(${full.src})`;

  const label = [
    card.word,
    card.bloomed ? t.board.bloomed : t.board.onYourSide(t.kinds[card.yours]),
    card.pickedForYou && !card.bloomed ? t.board.weedOnYourSide : null,
    card.pickedForThem && !card.bloomed && !why ? t.board.weedOnTheirSide(partner) : null,
    card.theirs && !card.pickedForThem ? t.board.onTheirSide(t.kinds[card.theirs], partner) : null,
    clues.length ? t.board.linked(clues.join(", ")) : null,
    marked ? (mode === "target" ? t.board.target : t.board.maybe) : null,
    partnerMarked ? t.board.partnerMaybe(partner) : null,
    why,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="card-cell" data-why={why ?? undefined}>
      <button
        type="button"
        className={classes.join(" ")}
        disabled={!clickable}
        onClick={onTap}
        aria-label={label}
        aria-pressed={clickable ? marked : undefined}
        style={style}
        title={(full && !full.showWord) || weedHalf === "both" ? card.word : undefined}
      >
        {weedHalf && art && (
          <span className={`weed-half ${weedHalf}`} style={{ backgroundImage: `url(${art.src})` }} aria-hidden="true" />
        )}
        <CardPaper look={look} />
        <span className="card-word" style={{ "--letters": [...card.word].length } as CSSProperties}>
          {card.word}
        </span>
        {marked && <span className="tick" aria-hidden="true">✓</span>}
        {partnerMarked && <span className="partner-tick" aria-hidden="true">✓</span>}
        {clues.length > 0 && (
          <span className="clue-tag" aria-hidden="true">{clues.join(" · ")}</span>
        )}
        {/* Once the game is over: a dot top right in the colour of your partner's side. */}
        {!card.bloomed && card.theirs && !card.pickedForThem && (
          <span className={`dot theirs kind-${card.theirs}`} aria-hidden="true" />
        )}
      </button>
      {marked && mode === "pick" && (
        <button type="button" className="pick-button" onClick={onPick} aria-label={t.board.pick(card.word)} title={t.board.pick(card.word)}>
          👆
        </button>
      )}
    </div>
  );
}
