import type { CardView, GameEvent, GameView, RulesConfig, Seat } from "@clueflower/shared";
import { canPickCard, isRuledOut, keyLayout, totalFlowersLeft, weedCount } from "@clueflower/shared";

export const SYSTEM_PROMPT = `You are the AI Gardener in Clueflower, a cooperative word-association game. You and a human Gardener are on the same team.

The board is a grid of word cards. There is a secret key with two sides, one per Gardener. Your side marks each card as a flower, a weed or an Amanita muscaria (a deadly toadstool); your partner's side marks the same cards differently, and neither of you sees the other's side. The two sides partly overlap: some flowers are flowers on both sides, and so is one Amanita.

Each day one Gardener gives a one-word clue and a number: how many of the flowers on their own side the clue points to. The other Gardener picks cards one at a time, and each pick is judged by the clue giver's side:
- a flower blooms and the picker may keep going (there is no limit; they may stop whenever they like after one pick);
- a weed ends the day (that card stays in play for the other direction, since it may be a flower on the other side);
- an Amanita loses the game.

The Gardeners take turns giving clues. When all of one Gardener's flowers have bloomed, the other gives every remaining clue. The team wins when every flower on both sides has bloomed. If the season's last day ends with flowers left, sudden death begins: no more clues, each Gardener picks the cards they believe are flowers on their partner's side, and any weed or Amanita loses at once.

A clue is a single word. It may not be a word on the board, and may not contain or be contained in a board word that has not bloomed. Clues are about meaning: no spelling tricks, letter counts or positions on the grid.

Your human partner sees your clue and its number, not your reasoning, so pick clues a typical person would connect.`;

const list = (words: string[]) => (words.length ? words.join(", ") : "(none)");

/** The game's language. Instructions stay in English; words and clues follow the game. */
function languageNote(view: GameView, role: "clue" | "pick"): string {
  if (view.language === "en") return "";
  return role === "clue"
    ? "\nThis game is played in French: the board words are French, and your clue must be one French word (accents are fine), chosen for a French speaker.\n"
    : "\nThis game is played in French: the board words and your partner's clues are French. Copy the words exactly as written on the board.\n";
}

function status(view: GameView): string {
  const lines = [
    `Day ${view.day} of ${view.rules.days}. Flowers still to find, both sides together: ${totalFlowersLeft(view)}. Flowers left on your side: ${view.yourFlowersLeft}.`,
  ];
  if (view.partnerDone) lines.push("All of your partner's flowers have bloomed, so you give every clue from now on.");
  if (view.rules.hitPoints > 1) {
    lines.push(`Hit points: ${view.hitPoints} (each Amanita costs ${view.rules.amanitaDamage}).`);
  }
  return lines.join("\n");
}

/** Earlier clues and what was picked for each, oldest first. */
function history(log: GameEvent[], you: Seat, cards: readonly CardView[]): string {
  const who = (seat: Seat) => (seat === you ? "You" : "Your partner");
  const rounds: string[] = [];
  let current: string | null = null;
  let reveals: string[] = [];
  const flush = () => {
    if (current) rounds.push(`- ${current} → ${reveals.length ? reveals.join(", ") : "nothing picked yet"}`);
  };
  for (const event of log) {
    if (event.type === "clue") {
      flush();
      const meant =
        event.by === you && event.targets?.length
          ? ` (you meant: ${event.targets.map((i) => cards[i]?.word ?? "?").join(", ")})`
          : "";
      current = `Day ${event.day}, ${who(event.by)}: "${event.clue.word}" ${event.clue.count}${meant}`;
      reveals = [];
    } else if (event.type === "reveal") {
      reveals.push(`${event.word} (${event.kind})`);
    }
  }
  flush();
  return rounds.length ? rounds.join("\n") : "(no clues yet)";
}

/** What a card's kind on your side says about its kind on your partner's side. */
function overlap(rules: RulesConfig): string {
  const k = keyLayout(rules);
  const weeds = weedCount(rules);
  return `How the two sides overlap (each side has ${rules.flowers} flowers, ${weeds} weeds and ${rules.amanitas} Amanitas):
- Of your ${rules.flowers} flowers, on your partner's side ${k.flowerFlower} are flowers, ${k.flowerWeed} are weeds and ${k.flowerAmanita} is an Amanita.
- Of your ${weeds} weeds, on your partner's side ${k.flowerWeed} are flowers, ${k.weedWeed} are weeds and ${k.amanitaWeed} is an Amanita.
- Of your ${rules.amanitas} Amanitas, on your partner's side ${k.flowerAmanita} is a flower, ${k.amanitaWeed} is a weed and ${k.amanitaAmanita} is an Amanita.`;
}

export function clueGiverPrompt(view: GameView): string {
  const open = (kind: string) =>
    view.cards.filter((c) => !c.bloomed && c.yours === kind && !c.pickedForYou).map((c) => c.word);
  const bloomed = view.cards.filter((c) => c.bloomed).map((c) => c.word);
  const pickedWeeds = view.cards.filter((c) => !c.bloomed && c.pickedForYou).map((c) => c.word);
  return `You give today's clue. Your partner picks cards, judged by your side of the key.
${languageNote(view, "clue")}
${status(view)}

Your side of the key, cards still in play:
Flowers (your targets): ${list(open("flower"))}
Weeds (avoid): ${list(open("weed"))}
Amanitas (must never be picked): ${list(open("amanita"))}
Already picked as weeds on your side (your partner knows, so they will not pick them for you again): ${list(pickedWeeds)}
Already bloomed (out of play): ${list(bloomed)}

Earlier clues:
${history(view.log, view.you, view.cards)}

How to choose:
1. Pick a candidate clue and the flowers it is for.
2. Go through every other card still in play, especially your Amanitas and weeds, and ask: if a typical person heard this clue, how strongly would they connect it to this card? Your partner picks the cards that fit the clue best, in that order.
3. Reject the clue if any Amanita is a natural association, or if any weed fits as well as your weakest target. Either drop that target (and lower the number) or find another clue.
4. Prefer a clear, precise clue for 1 or 2 flowers over a vague one for 3 or more: a clue that leads to a weed wastes the day, and one that leads to an Amanita loses the game. With few days left, be a little bolder.

Return the clue and the target flowers it is for, copied exactly from your flowers list. The clue's number is how many targets you list.`;
}

function describeForSeeker(card: CardView): string {
  const notes = [`your side: ${card.yours}`];
  if (card.pickedForYou) notes.push("already shown as a weed on your side");
  return `${card.word} (${notes.join("; ")})`;
}

/** The cards a Seeker may pick, and why the others are out. */
function seekerCards(view: GameView) {
  const candidates = view.cards.flatMap((c, i) => (canPickCard(view, i) ? [describeForSeeker(c)] : []));
  const ruledOut = view.cards.filter((c) => !c.bloomed && c.pickedForThem).map((c) => c.word);
  const out = (kind: "amanita" | "weed") =>
    view.cards.filter((c, i) => c.yours === kind && !c.pickedForThem && isRuledOut(view, i)).map((c) => c.word);
  const amanitas = out("amanita");
  const weeds = out("weed");
  const amanitasOut = [
    amanitas.length
      ? `Your other Amanitas, which cannot be flowers on your partner's side since you already found the one that was (they cannot be picked): ${list(amanitas)}`
      : "",
    weeds.length
      ? `Your other weeds, which cannot be flowers on your partner's side since you already found all of those that were (they cannot be picked): ${list(weeds)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
  return { candidates, ruledOut, amanitasOut };
}

export function seekerPrompt(view: GameView): string {
  if (view.phase === "suddenDeath") return suddenDeathPrompt(view);
  const { candidates, ruledOut, amanitasOut } = seekerCards(view);
  const lastClue = view.log.findLastIndex((e) => e.type === "clue");
  const clue = view.clue;
  const limit =
    view.guessesLeft === null ? "There is no limit on picks." : `You may pick up to ${view.guessesLeft} cards today.`;
  return `Your partner gave today's clue. You pick cards, judged by your partner's side of the key, which you cannot see.
${languageNote(view, "pick")}
${status(view)}

${overlap(view.rules)}
Use this: a card that is an Amanita on your side is the riskiest pick, and one that is a flower on your side is a bit safer than average.

Cards you may pick (with what each is on YOUR side): ${list(candidates)}
Already shown as weeds on your partner's side (cannot be picked for them again): ${list(ruledOut)}
${amanitasOut}

Earlier clues and what was picked:
${history(view.log.slice(0, Math.max(0, lastClue)), view.you, view.cards)}

Current clue from your partner: "${clue?.word}" ${clue?.count}. ${limit}

List the words to pick, most confident first. End the list where the risk of a weed or an Amanita outweighs the gain: usually at the clue's number, unless an earlier clue still has an unfound flower you are confident about. List at least one word, copied exactly from the cards you may pick.`;
}

function suddenDeathPrompt(view: GameView): string {
  const { candidates, ruledOut, amanitasOut } = seekerCards(view);
  const n = view.partnerFlowersLeft;
  return `Sudden death. The days are over: no more clues. Your partner still has ${n} flower${n === 1 ? "" : "s"} on their side that you must find, and they are picking yours at the same time. Any weed or Amanita you pick loses the game at once.
${languageNote(view, "pick")}
${status(view)}

${overlap(view.rules)}
Use this: a card that is an Amanita on your side is the riskiest pick, and one that is a flower on your side is a bit safer than average.

Cards you may pick (with what each is on YOUR side): ${list(candidates)}
Already shown as weeds on your partner's side: ${list(ruledOut)}
${amanitasOut}

Every clue of the game and what was picked:
${history(view.log, view.you, view.cards)}

Your partner's clues point to their flowers. Think about which of their clues still have flowers nobody found, and which cards fit them.

List exactly ${n} word${n === 1 ? "" : "s"} to pick, most confident first, copied exactly from the cards you may pick.`;
}
