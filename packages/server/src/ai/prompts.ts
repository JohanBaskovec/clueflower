import type { GameEvent, GameView } from "@clueflower/shared";
import { flowersRemaining } from "@clueflower/shared";

export const SYSTEM_PROMPT = `You are the AI Gardener in Clueflower, a cooperative word-association game. You and a human Gardener are on the same team.

The board is a grid of word cards. A secret key marks each card as a flower (the team's targets), a weed (a wrong guess that ends the turn) or the Amanita muscaria (a deadly toadstool: picking it costs hit points, and at zero hit points the game is lost).

Each day, the Clue Giver, who sees the key, gives a one-word clue and a number: how many flowers the clue points to. The Seeker, who sees only the words, then picks cards one at a time. A flower lets the Seeker keep going; a weed ends the day. The team wins by finding every flower before the season's last day ends.

A clue is a single word. It may not be a word on the board, and may not contain or be contained in an unrevealed board word. Clues are about meaning: no spelling tricks, letter counts or positions on the grid.

Your human partner sees your clue and its number, not your reasoning, so pick clues a typical person would connect.`;

const list = (words: string[]) => (words.length ? words.join(", ") : "(none)");

function status(view: GameView): string {
  const lines = [
    `Day ${view.day} of ${view.rules.days}. Flowers still to find: ${flowersRemaining(view)}.`,
  ];
  if (view.rules.hitPoints > 1) {
    lines.push(`Hit points: ${view.hitPoints} (each Amanita costs ${view.rules.amanitaDamage}).`);
  }
  return lines.join("\n");
}

/** Earlier clues and what the Seeker found for each, oldest first. */
function history(log: GameEvent[]): string {
  const rounds: string[] = [];
  let current: string | null = null;
  let reveals: string[] = [];
  const flush = () => {
    if (current) rounds.push(`- ${current} → ${reveals.length ? reveals.join(", ") : "nothing picked"}`);
  };
  for (const event of log) {
    if (event.type === "clue") {
      flush();
      current = `"${event.clue.word}" ${event.clue.count}`;
      reveals = [];
    } else if (event.type === "reveal") {
      reveals.push(`${event.word} (${event.kind})`);
    }
  }
  flush();
  return rounds.length ? rounds.join("\n") : "(no clues yet)";
}

export function clueGiverPrompt(view: GameView): string {
  const hidden = (kind: string) =>
    view.cards.filter((c) => !c.revealed && c.kind === kind).map((c) => c.word);
  const revealed = view.cards.filter((c) => c.revealed).map((c) => `${c.word} (${c.kind})`);
  return `You are the Clue Giver.

${status(view)}

Flowers not yet found (your targets): ${list(hidden("flower"))}
Weeds (avoid): ${list(hidden("weed"))}
Amanita (must never be picked): ${list(hidden("amanita"))}
Already revealed: ${list(revealed)}

Earlier clues:
${history(view.log)}

Give the best clue for your partner. Link several flowers when you can do it safely, but make sure nothing about the clue points toward the Amanita, and weigh how strongly it suggests each weed. A safe clue for 2 beats a risky clue for 4. With few days left, be bolder.

Return the clue, its number, and the target flowers you mean (the number of targets should equal the number).`;
}

export function seekerPrompt(view: GameView): string {
  const hidden = view.cards.filter((c) => !c.revealed).map((c) => c.word);
  const revealed = view.cards.filter((c) => c.revealed).map((c) => `${c.word} (${c.kind})`);
  const clue = view.clue;
  return `You are the Seeker.

${status(view)}

Unrevealed words: ${list(hidden)}
Already revealed: ${list(revealed)}

Earlier clues and what was found:
${history(view.log.slice(0, Math.max(0, view.log.findLastIndex((e) => e.type === "clue"))))}

Current clue: "${clue?.word}" ${clue?.count}. You may pick up to ${view.guessesLeft} cards today.

List the unrevealed words to pick, most confident first. End the list where the risk of a weed or the Amanita outweighs the gain. You may spend a pick on a flower from an earlier clue that was not found yet. List at least one word, copied exactly from the unrevealed words.`;
}
