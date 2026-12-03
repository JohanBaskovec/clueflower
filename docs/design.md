# Clueflower: design doc

## Overview

Clueflower is a cooperative word-association game played in the browser: two Gardeners take turns giving one-word clues to grow a garden of flowers while avoiding weeds and deadly toadstools.

The board is a grid of word cards. A secret key with two sides, one per Gardener, says what each card hides:

- **Flowers (green)**: beautiful flowers and plants. Finding all of them wins the game.
- **Weeds (brown)**: a wrong guess. It ends the turn.
- **Amanita muscaria (black)**: the red-and-white toadstool. Picking it loses the game at once.

Modes:

- **Solo**: one player and an AI Gardener (Claude). Both give clues and both guess.
- **Duo**: two players online, one room link.
- **Languages**: games in English or French (see [Languages](#languages)).
- **Later**: picture mode (images instead of words), more players, and rule variants such as bigger boards and hit points.

The mechanics follow the familiar clue-and-guess genre, but the name, theme, word list and art are all our own. We never use another game's name or assets.

## Rules (base game, v1)

The two Gardeners win together by finding every flower before the season's days run out. There are no fixed roles: each day one Gardener gives a clue (the **Clue Giver**) and the other picks cards (the **Seeker**), and they take turns.

Each Gardener sees all 25 words and **their own side of the key**, never their partner's. Your side marks the cards your partner must find when *you* give a clue:

| Your side of the key | Count (default) | When your partner picks it during your clue |
| --- | --- | --- |
| Flower | 9 | It blooms; your partner may keep picking |
| Weed | 13 | The turn ends |
| Amanita muscaria | 3 | The game is lost |

The two sides overlap, and a card's kind on your side is a hint about your partner's:

| Card on side A / side B | Cards |
| --- | --- |
| Flower / flower | 3 |
| Flower / weed, and weed / flower | 5 each |
| Flower / Amanita, and Amanita / flower | 1 each |
| Amanita / Amanita | 1 |
| Amanita / weed, and weed / Amanita | 1 each |
| Weed / weed | 7 |

So there are 15 flowers to find in all (9 per side, 3 shared).

**Before each game** the room is in its lobby. Every Gardener picks a nickname (shown on the board and in the journal), the host (the Gardener who opened the room) sets up the game, which today means its language, the other Gardener presses **Ready**, and the host presses **Start**. In Solo, Claude is always ready. Changing the language asks the other Gardener to confirm again. After a game, **Play again** returns everyone to the lobby with the same nicknames and settings.

A turn (one "day"):

1. On day 1, whoever has a good clue first gives it. In Solo, the player can also hand the first clue to Claude, which otherwise waits. After that the Gardeners alternate.
2. The Clue Giver types one word and taps the flowers on their own side that it is for, for example *petal* for ROSE, TULIP and DAISY. The Seeker sees *petal 3*: the number is how many flowers were tapped (the button says *Give clue for 3 cards*). A clue may point to no card at all, giving *petal 0* (the player is first asked to confirm, since it is usually a slip); the Seeker still picks at least one card. Claude's clues always point to at least one flower. The word should not be on the board, or contain or be contained in a board word that has not bloomed. Players are trusted to follow this: the game does not check their clue words (only an empty clue is refused). Claude's clues are checked. The chosen cards (the clue's **targets**) stay secret from the Seeker until the game ends; the Clue Giver sees a small tag with the clue on each of them.
   While the partner plays (gives their clue or picks), a Gardener with flowers left can already prepare their next clue: type the word and tap its flowers. It is kept, minus any card that blooms in between, and can be given once it is their turn.
   On the board, each card's colour is its kind on your own side: green for flowers, light brown for weeds, black (with white text) for Amanitas. Cards carry no icons. Once the game is over, a dot top right shows the colour of your partner's side.
   Every card looks like a well-used playing card, drawn in code (`CardPaper.tsx`, SVG): a faint sheen on coated paper, barely visible yellowing, edges very slightly darker where fingers held them, softly worn corners, sometimes a faint smudge, a soft shadow and a slight tilt. No borders or grain. It is seeded from the card's word, so cards differ a little but each keeps its look all game. Phones get the same effects at a smaller scale.
   Revealed cards get a picture (`packages/client/public/cards`): each found flower a vegetable (15, one per flower, in the order they bloom) that covers the word, since it is out of play; an Amanita the poison bed, with the word still readable on top; each weed one of 4 weed beds in turn, drawn by halves since a weed picked for one side stays in play for the other: the left half when it was picked on your side, the right half when it was picked on your partner's side (the word stays readable on a label), and the whole picture covering the word once it was picked on both sides and is out of play.
3. The Seeker picks cards one at a time, judged by the **Clue Giver's** side. Tapping a card marks it ✓ as a maybe (tap again to unmark); only the 👆 button on a marked card picks it. The Clue Giver sees these maybes live, with a dashed yellow ring (`RoomLogic.setMarks`; the targets of a clue are never shared this way). They must pick at least one. A flower blooms and they may keep going, with no limit; they may stop whenever they like.
   Of each Gardener's 3 Amanitas, one is a flower on the partner's side; of their 13 weeds, 5 are (`partnerFlowersAmong`). Once a Gardener has found that one Amanita, their other two Amanitas cannot be the partner's flowers, and once they have found those 5 weeds, the same goes for their other weeds: these cards are greyed out and cannot be picked (`ruledOutForPartner`, also in sudden death). While picking, hovering a card that cannot be picked shows why in a tooltip.
4. A weed ends the turn. The card stays in play for the other direction (it may be a flower on the other side), but cannot be picked again for the same Clue Giver. An Amanita ends the game.
5. The day ends and the other Gardener gives the next clue. Once all of one Gardener's flowers have bloomed, they have nothing left to clue, so their partner gives every remaining clue.

The Gardeners win when all 15 flowers have bloomed, and lose on an Amanita. The score is the number of days left over. Once the game is over, the journal shows what each clue was meant for, for example *Rosa: PETAL 3 for rose, tulip, daisy*.

**Sudden death.** If the 9th day ends with flowers left, no more clues can be given. Either Gardener may pick, in any order, the cards they believe are flowers on their partner's side. Each pick is judged by the partner's side: a flower blooms, and any weed or Amanita loses the game at once (hit points do not help). Finding the last flower wins with 0 days to spare. A Gardener who has found all of their partner's flowers has nothing left to pick. In Solo, Claude picks its cards by itself while the human picks theirs; the order does not change who must find which flowers.

Every number above lives in the rules config (see [Rules engine and variants](#rules-engine-and-variants)), so playtesting can tune it without code changes.

## Tech stack

TypeScript everywhere, one repo, with the game rules written once and shared by the browser and the server. Everything runs on Cloudflare.

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript | Shared types and rules between client and server |
| Repo | pnpm workspaces: `shared`, `server`, `client` | One place for rules; each side imports them |
| Frontend | React 19 + Vite | The game is mostly UI: a card grid, inputs, a lobby, text |
| Animation | CSS transitions (Framer Motion if needed) | Card flips and blooms without a game engine |
| Server | Cloudflare Worker | Serves the built app and the `/api` routes; one `wrangler deploy` |
| Realtime | Durable Objects + plain WebSockets | One object per room holds its state and both players' sockets |
| AI | Claude API via `@anthropic-ai/sdk`, server only | The API key is a Worker secret and never reaches the browser |
| Tests | Vitest | Fast unit tests for the rules engine, rooms and limits |

**Why not Phaser.** Phaser is built for canvas games with sprites, physics and a game loop. Clueflower is mostly interface: text, input fields, a lobby, layouts that must work on phones. Those are easy in the DOM and painful on a canvas. If we later want an animated garden scene, a PixiJS or Phaser canvas can live inside one React component.

**Why Durable Objects.** A Durable Object is a small stateful server addressed by name, so "one object per room code" maps directly onto the game. It keeps the room's state in its own storage (rooms survive deploys and restarts), holds both WebSockets, and hibernates when idle, so quiet rooms cost nothing. SQLite-backed Durable Objects are available on the Workers Free plan. This replaced the first prototype's Node + Socket.IO server, which Workers cannot host.

## Architecture

The room's Durable Object is the only place both sides of the key exist. Browsers send actions over a WebSocket; the room checks them with the rules engine and sends each player back only their own view: their side of the key, plus what picks have revealed.

```mermaid
flowchart LR
  subgraph B["Browsers"]
    direction TB
    CG["Gardener A's browser<br/>words and side A of the key"]
    SK["Gardener B's browser<br/>words and side B of the key"]
  end
  subgraph CF["Cloudflare"]
    direction TB
    W["Worker<br/>serves the app, POST /api/rooms"]
    R["Room Durable Object, one per game<br/>full state and both key sides, rules engine,<br/>viewFor(seat) sends one side only"]
    G["Guard Durable Object<br/>visitor limits, daily AI budget"]
  end
  C["Claude API<br/>Solo only"]

  CG <-->|"WebSocket"| R
  SK <-->|"WebSocket"| R
  W -->|"creates"| R
  W -->|"checks visitor"| G
  R -->|"reserves AI call"| G
  R -->|"AI turn"| C
```

A Gardener's page never holds their partner's side of the key, so opening the browser's dev tools reveals nothing.

```
clueflower/
  packages/shared   types, RulesConfig, rules engine, word list, wire protocol
  packages/server   Cloudflare Worker, room and Guard Durable Objects, AI Gardener
  packages/client   React UI
```

- `POST /api/rooms` creates a room; `GET /api/rooms/:code/ws?playerId=…` opens the room's WebSocket.
- Each player gets an id saved in the browser, so a refresh or a dropped connection rejoins the same seat.
- A room link like `/?room=K7QF` invites the second Gardener. Joining seats them in the lobby; the game starts when the host presses Start (`RoomLogic.setProfile`, `setup`, `start`, `toLobby`).
- Each browser keeps the nickname, the last game language and the interface language in `localStorage`, so the next room starts with them.
- Rooms nobody has touched for a day are deleted by a Durable Object alarm.
- Branch previews get their own `previews` block in `wrangler.jsonc` (bindings and vars are not inherited) and always use the practice bot.
- Rooms deal their words in the room's language; see [Languages](#languages).
- Room rules live in a transport-free `RoomLogic` class (`packages/server/src/room.ts`) with unit tests; the Durable Object only adds storage and sockets.

## Rules engine and variants

The rules are pure functions in `packages/shared`: no network, no clock, no randomness except a seeded generator passed in. That makes them easy to test and lets the client reuse them, for example to know which cards can be tapped.

- `createGame(rules, language, rng)` deals a board from that language's word list, plus both sides of the key.
- `applyAction(state, seat, action)` returns the next state or a `Problem` (an error code, see [Languages](#languages)). Seats are `"a"` and `"b"`; the engine checks that the seat may act. Actions: `giveClue` (a word and its target cards; the number is their count), `guess`, `endGuessing`, and `pass` (hand the first clue to the partner).
- `viewFor(state, seat)` returns what one player may see: their own side of the key, plus the partner's kinds only where a pick revealed them, and the targets of their own clues only. Both sides and every clue's targets are shown once the game ends.

Every tunable number lives in one `RulesConfig` object:

| Field | Default | Meaning |
| --- | --- | --- |
| `cardCount` | 25 | Cards on the board |
| `flowers` | 9 | Flowers on each side of the key |
| `amanitas` | 3 | Amanitas on each side |
| `sharedFlowers` | 3 | Cards that are flowers on both sides |
| `sharedAmanitas` | 1 | Cards that are Amanitas on both sides |
| `flowerAmanitas` | 1 | Per side: flowers that are an Amanita on the other side |
| `days` | 9 | Turns in a season |
| `suddenDeath` | `true` | After the last day: sudden death (`true`) or an immediate loss (`false`) |
| `extraGuesses` | `null` | Picks allowed beyond the clue's number; `null` means no limit |
| `hitPoints` | 1 | Gardener health at the start |
| `amanitaDamage` | 1 | Health lost per Amanita |

Weeds fill the rest of each side; `keyLayout(rules)` derives the full overlap table above. With the defaults, one Amanita loses the game, as in the base rules. The variants we want to try are config changes: a 36-card board with 3 hit points is `{ cardCount: 36, hitPoints: 3 }`, and capping picks at the number plus one is `{ extraGuesses: 1 }`. A variant that needs new behaviour (say, weeds that spread) adds a field and a rule in one place, covered by a test.

## Languages

Two separate languages:

| | Chosen | Applies to | Stored |
| --- | --- | --- | --- |
| **Game language** | By the host in the room's lobby, before each game (starting from their last choice) | The card words and the clues, for both Gardeners | `RoomState.language` and `GameState.language` |
| **Interface language** | The EN / FR switch in the header, at any time | Everything else on one player's screen: buttons, rules, log, errors | The player's browser (`localStorage`), defaulting to the browser's language |

So two friends can play a French game while one reads the interface in English. Switching the interface mid-game changes no words on the board.

- **Supported**: English (`en`) and French (`fr`). `Language`, `LANGUAGES` and `LANGUAGE_NAMES` live in `packages/shared/src/language.ts`.
- **Word lists**: `WORDS` in `packages/shared/src/words.ts` holds one list per language. The French list has 344 nouns, written in capitals with their accents (`ÉCUREUIL`, `CŒUR`); no two are the same once accents are removed.
- **Clue checks** (`validateClue`, applied to Claude's clues only) compare words without accents or case, so `etoile` is caught on a board with `ÉTOILE`. Clues may contain apostrophes and hyphens (`aujourd'hui`, `arc-en-ciel`).
- **Errors travel as codes.** The server never sends display text: every refusal is a `Problem` (`{ code, params }`, in `packages/shared/src/problems.ts`), and each browser shows it in its own interface language with `problemText(problem, language)`. The same goes for AI errors shown in the room.
- **Interface text** lives in `packages/client/src/i18n/messages.ts`, one typed `Messages` object per language, so a missing translation is a type error. Components read it through `useI18n()`. French uses *tu* for the player.
- **The AI Gardener** keeps English instructions; for a French game the prompt adds a note that the board and clues are French and its clue must be one French word. The practice bot has its own French clue words.
- Long words (many French ones) shrink to fit their card instead of breaking mid-word.
- Rooms saved before languages existed load as English.

Adding a language means a word list, a `problems.ts` text block, a `Messages` object and practice-bot clue words; TypeScript points at each place.

## AI Gardener

In Solo mode Claude is the other Gardener (seat `b`), called from the room's Durable Object through the Claude API. It is a partner, not an opponent. It only ever receives its own view: its side of the key, never the human's.

- **On day 1** it waits: the human gives the first clue or hands it over.
- **Giving a clue**, it receives its side of the key (flowers, weeds and Amanitas still in play) and its earlier clues with their targets, and returns `{ clue, targets }`; the number is the count of targets. The prompt walks it through checking every weed and Amanita against the clue before answering, and prefers a precise clue for 1 or 2 over a vague one for 3 or more.
- **Picking**, it receives the clue, its own side of the key and the overlap table, since a card's kind on its side hints at the human's (an Amanita on its side is the riskiest pick). It returns an ordered list of picks; the room plays them one at a time and stops when the turn ends. If the day then passes to the AI, it gives the next clue straight away.
- **In sudden death**, it receives every clue of the game and the number of the human's flowers left, and returns exactly that many picks, most confident first. It asks again if picks are still needed.
- Answers come back as JSON matching a schema (structured outputs), checked again on the server. An illegal clue, such as a word on the board or a target that is not one of its flowers, triggers one retry, then the practice bot. Nicknames are never sent to Claude.
- Models: Claude Opus 5.5 gives clues (the hard job: one word that links several flowers and stays clear of every weed and Amanita; Sonnet 5.5 often led players to weeds in playtests), and also picks cards (Haiku 5.5 picked poorly in playtests). Both roles run at `medium` effort. Each role's model and effort are set in `wrangler.jsonc` (`AI_CLUE_MODEL`, `AI_CLUE_EFFORT`, `AI_SEEKER_MODEL`, `AI_SEEKER_EFFORT`).
- Server-side refusal fallbacks are on for models that support them (Opus, Sonnet), so a rare safety decline is retried on another model. A model without them (such as Haiku) falls back to the practice bot instead.
- Without an API key, or when the API fails, a simple practice bot plays and the players see why.

**API access.** A Claude.ai Pro or Max subscription cannot be used by an app. The game needs a Claude API account at console.anthropic.com, billed per use. The key is a Worker secret (`wrangler secret put ANTHROPIC_API_KEY`), and locally lives in `.dev.vars` at the repo root.

**Cost.** A move sends about 1,500 tokens in and gets a few hundred to a few thousand tokens of thinking and answer back (thinking is billed as output). A clue from Opus 5.5 ($4 / $20 per million input / output tokens) costs two to six cents, and a guess about the same. A full Solo game is roughly 6 to 12 moves, so about 20 to 60 cents.

**Budgets.** Spending is capped in three layers:

| Layer | Default | Where |
| --- | --- | --- |
| Claude API requests per UTC day, all rooms | 150 | `AI_MAX_CALLS_PER_DAY` in `wrangler.jsonc` |
| Claude API requests per room, across its games | 40 | `AI_MAX_CALLS_PER_ROOM` |
| New Solo games per visitor per hour | 5 | `SOLO_ROOMS_PER_VISITOR_PER_HOUR` |
| New rooms of any kind per visitor per hour | 30 | `ROOMS_PER_VISITOR_PER_HOUR` |
| Monthly spend, hard stop | you choose | Claude Console workspace spend limit |

The app-side budgets are checked before every Claude request, by the room (per-room cap) and the global Guard Durable Object (daily cap, visitor limits). A visitor is a SHA-256 hash of their IP address; raw addresses are never stored. When any budget runs out, the practice bot plays that move and the players see a short explanation.

**Picture mode.** Claude can read images, so the AI can play with pictures directly. A cheaper, more predictable option is to write a short description of each picture once and send that.

## Roadmap

The foundation is done; everything after phase 2 waits until playtests confirm the base game is fun.

```mermaid
flowchart TD
  P1["1. Foundation (done)<br/>Monorepo, rules engine with tests, Duo rooms, basic UI, AI Gardener, Cloudflare deploy, cost limits"]
  P2["2. Playable<br/>Playtests, tune days and card counts, card animations"]
  GATE{"Playtests show<br/>the base game is fun"}
  P3["3. Garden look<br/>Card art for flowers, weeds and the Amanita; sound; phone layout"]
  P4["4. Picture mode<br/>Image cards; the AI plays from picture descriptions or from the images"]
  P5["5. Variants<br/>Bigger boards, hit points, more players"]
  P1 --> P2 --> GATE --> P3 --> P4 --> P5
```

Phases 4 and 5 can swap order depending on what playtests ask for first.

## Open questions

- [ ] Is 9 days right for 15 flowers? Tune after the first playtests.
- [ ] Which language next, if any? Should the French list avoid words that are nearly the same in English?
- [ ] Accounts and saved stats, or anonymous rooms only?
- [ ] Is Opus good enough in both roles, and does `high` effort pay off?
- [ ] Are the default AI budgets right once real costs are known?
- [ ] More weed pictures, so they repeat less often?
