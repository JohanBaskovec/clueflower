# Clueflower: design doc

## Overview

Clueflower is a cooperative word-association game played in the browser: two Gardeners trade one-word clues to grow a garden of flowers while avoiding weeds and one deadly toadstool.

The board is a grid of word cards. A secret key says what each card hides:

- **Flowers (green)**: beautiful flowers and plants. Finding all of them wins the game.
- **Weeds (brown)**: a wrong guess. It ends the turn.
- **Amanita muscaria (black)**: the red-and-white toadstool. Picking it loses the game at once.

Modes:

- **Solo**: one player and an AI Gardener (Claude). The player chooses whether they give clues or guess.
- **Duo**: two players online, one room link.
- **Later**: picture mode (images instead of words), more players, and rule variants such as bigger boards and hit points.

The mechanics follow the familiar clue-and-guess genre, but the name, theme, word list and art are all our own. We never use another game's name or assets.

## Rules (base game, v0)

The two Gardeners win together by finding every flower before the season's days run out. One is the **Clue Giver** (sees the key), the other is the **Seeker** (sees only the words). Roles swap between games, never during one.

| Card | Count (default) | When the Seeker picks it |
| --- | --- | --- |
| Flower | 9 | It blooms; the Seeker may keep guessing |
| Weed | 15 | The turn ends |
| Amanita muscaria | 1 | The game is lost |

A turn (one "day"):

1. The Clue Giver gives one word and a number, for example *petal 3*. The word may not be on the board, or contain or be contained in a board word.
2. The Seeker picks cards one at a time. They must pick at least one, and at most the number + 1.
3. Each flower lets them keep going; they may stop whenever they like.
4. A weed ends the turn. The Amanita ends the game.
5. The day ends and the next one starts.

The Gardeners win when all flowers have bloomed, and lose on the Amanita or when the last day ends with flowers left. The score is the number of days left over. The default season is 6 days.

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

The room's Durable Object is the only place the full key exists. Browsers send actions over a WebSocket; the room checks them with the rules engine and sends each player back only the view their role allows.

```mermaid
flowchart LR
  subgraph B["Browsers"]
    direction TB
    CG["Clue Giver's browser<br/>sees words and kinds"]
    SK["Seeker's browser<br/>sees words only"]
  end
  subgraph CF["Cloudflare"]
    direction TB
    W["Worker<br/>serves the app, POST /api/rooms"]
    R["Room Durable Object, one per game<br/>full state and key, rules engine,<br/>viewFor(role) strips hidden kinds"]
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

The Seeker's page never holds the hidden card kinds, so opening the browser's dev tools reveals nothing.

```
clueflower/
  packages/shared   types, RulesConfig, rules engine, word list, wire protocol
  packages/server   Cloudflare Worker, room and Guard Durable Objects, AI Gardener
  packages/client   React UI
```

- `POST /api/rooms` creates a room; `GET /api/rooms/:code/ws?playerId=…` opens the room's WebSocket.
- Each player gets an id saved in the browser, so a refresh or a dropped connection rejoins the same seat.
- A room link like `/?room=K7QF` invites the second Gardener.
- Rooms nobody has touched for a day are deleted by a Durable Object alarm.
- Branch previews get their own `previews` block in `wrangler.jsonc` (bindings and vars are not inherited) and always use the practice bot.
- Room rules live in a transport-free `RoomLogic` class (`packages/server/src/room.ts`) with unit tests; the Durable Object only adds storage and sockets.

## Rules engine and variants

The rules are pure functions in `packages/shared`: no network, no clock, no randomness except a seeded generator passed in. That makes them easy to test and lets the client reuse them, for example to check a clue before sending it.

- `createGame(rules, words, rng)` deals a board and a key.
- `applyAction(state, action)` returns the next state or an error. Actions: `giveClue`, `guess`, `endGuessing`.
- `viewFor(state, role)` returns what one player may see. The Seeker's view never contains hidden card kinds.

Every tunable number lives in one `RulesConfig` object:

| Field | Default | Meaning |
| --- | --- | --- |
| `cardCount` | 25 | Cards on the board |
| `flowers` | 9 | Flower cards |
| `amanitas` | 1 | Amanita cards |
| `days` | 6 | Turns in a season |
| `extraGuesses` | 1 | Guesses allowed beyond the clue's number |
| `hitPoints` | 1 | Gardener health at the start |
| `amanitaDamage` | 1 | Health lost per Amanita |

Weeds fill the rest of the board. With the defaults, one Amanita loses the game, as in the base rules. The variants we want to try are config changes: a 36-card board with 3 Amanitas and 3 hit points is `{ cardCount: 36, amanitas: 3, hitPoints: 3 }`. A variant that needs new behaviour (say, weeds that spread) adds a field and a rule in one place, covered by a test.

## AI Gardener

In Solo mode Claude plays the other role, called from the room's Durable Object through the Claude API. It is a partner, not an opponent.

- **As Clue Giver** it receives the Clue Giver's view (all words and kinds, what has bloomed) and returns `{ clue, count, targets }`.
- **As Seeker** it receives the Seeker's view and the clue, and returns an ordered list of guesses. The room plays them one at a time and stops when the turn ends.
- Answers come back as JSON matching a schema (structured outputs), checked again by the rules engine. An illegal clue, such as a word on the board, triggers one retry, then the practice bot.
- Models: Claude Sonnet 5.5 gives clues (the hard job: one word that links several flowers and stays clear of the Amanita), and Claude Haiku 5.5 picks cards. Both run at `medium` effort. Each role's model and effort are set in `wrangler.jsonc` (`AI_CLUE_MODEL`, `AI_CLUE_EFFORT`, `AI_SEEKER_MODEL`, `AI_SEEKER_EFFORT`).
- Server-side refusal fallbacks are on for models that support them (Sonnet, Opus), so a rare safety decline is retried on another model. Haiku has none, so a decline there goes to the practice bot.
- Without an API key, or when the API fails, a simple practice bot plays and the players see why.

**API access.** A Claude.ai Pro or Max subscription cannot be used by an app. The game needs a Claude API account at console.anthropic.com, billed per use. The key is a Worker secret (`wrangler secret put ANTHROPIC_API_KEY`), and locally lives in `.dev.vars` at the repo root.

**Cost.** A move sends about 1,500 tokens in and gets a few hundred to a few thousand tokens of thinking and answer back (thinking is billed as output). A clue from Sonnet 5.5 ($2 / $10 per million input / output tokens) costs one to three cents; a guess from Haiku 5.5 ($0.10 / $0.50) about a tenth of a cent. A full Solo game is roughly 6 to 12 moves.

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

- [ ] Is 6 days right for 9 flowers? Tune after the first playtests.
- [ ] Should a weed cost more than ending the turn (for example, one day lost)?
- [ ] Word list: English only at first, or French too?
- [ ] Accounts and saved stats, or anonymous rooms only?
- [ ] Are Sonnet (clues) and Haiku (guesses) good enough, and which effort levels feel best?
- [ ] Are the default AI budgets right once real costs are known?
- [ ] Art direction for the cards: illustrated, photographic, or minimal icons?
