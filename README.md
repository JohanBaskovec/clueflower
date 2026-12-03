# Clueflower

A cooperative word-association game for the browser. Two Gardeners, each seeing a different side of the garden key, take turns giving one-word clues to grow a garden of 15 flowers in 9 days, avoiding weeds and the deadly Amanita muscaria.

- **Solo**: play with an AI Gardener (Claude) as your partner.
- **Duo**: share a room link and play with a friend.

Each room opens in a lobby: Gardeners pick nicknames, the host picks the word language (English or French), the other Gardener presses Ready and the host starts. Each player can switch the interface between English and French at any time. Nicknames and languages are remembered for the next game.

Design doc (rules, architecture, roadmap): [docs/design.md](docs/design.md)

It runs entirely on Cloudflare: one Worker serves the React app and the API, and each game room is a Durable Object holding both players' WebSockets.

## Getting started

Requires Node 22+ and pnpm 10 (`corepack enable` gives you pnpm).

```bash
pnpm install
pnpm dev
```

Open http://localhost:5173. `pnpm dev` runs Vite (with hot reload) and `wrangler dev` (the Worker and its Durable Objects, on port 8787). Vite forwards `/api` to the Worker.

### Playing with Claude

Without an API key, the AI seat is filled by a practice bot (rule-abiding, but it picks at random). To play with Claude locally:

1. Create an API key at https://console.anthropic.com (a Claude.ai subscription does not cover API use). Put it in a dedicated workspace with a monthly spend limit.
2. Copy `.dev.vars.example` to `.dev.vars` (both at the repo root) and set `ANTHROPIC_API_KEY`.
3. Restart `pnpm dev`.

## Deploying to Cloudflare

One-time setup:

```bash
pnpm exec wrangler login
```

```bash
pnpm exec wrangler secret put ANTHROPIC_API_KEY
```

Then, every time you want to ship:

```bash
pnpm run deploy
```

This builds the client and runs `wrangler deploy`. `wrangler.jsonc` sits at the repo root, so Cloudflare Workers Builds also works with its default commands (`pnpm run build`, then `npx wrangler deploy`, or `npx wrangler preview` on other branches). The game is served at `https://clueflower.<your-subdomain>.workers.dev`. The first deploy creates the Durable Objects; they use SQLite storage, which the Workers Free plan supports. To use your own domain, add a route or custom domain in the Cloudflare dashboard (Workers & Pages → clueflower → Settings → Domains & Routes).

(Use `pnpm run deploy`, not `pnpm deploy`, which is a different built-in pnpm command.)

## Cost safeguards

Claude API usage is capped in three layers:

1. **Anthropic workspace spend limit**: the hard stop, set in the Claude Console. Requests fail once it's reached.
2. **App-side budgets** in `wrangler.jsonc` (`vars`), enforced before every Claude request:

   | Variable | Default | Meaning |
   | --- | --- | --- |
   | `AI_MAX_CALLS_PER_DAY` | 150 | Claude API requests per UTC day, all rooms together |
   | `AI_MAX_CALLS_PER_ROOM` | 40 | Claude API requests in one room, across its games |
   | `SOLO_ROOMS_PER_VISITOR_PER_HOUR` | 5 | New Solo games per IP address per hour |
   | `ROOMS_PER_VISITOR_PER_HOUR` | 30 | New rooms of any kind per IP address per hour |

3. **Graceful fallback**: when a budget runs out or the API fails, the practice bot plays that move and the players see why.

Claude Opus 5.5 gives the clues and Claude Haiku 5.5 picks the cards. A clue costs two to six cents and a guess about a tenth of a cent, so the default daily cap of 150 requests keeps worst-case spend under ten dollars a day. Change each role's model and effort with `AI_CLUE_MODEL`, `AI_CLUE_EFFORT`, `AI_SEEKER_MODEL` and `AI_SEEKER_EFFORT` in the same file. Visitor limits store a hash of the IP address, never the address itself.

Branch previews (`wrangler preview`, which Workers Builds runs on non-production branches) use the `previews` block in `wrangler.jsonc`. Previews don't inherit bindings or vars, so the block repeats them, and it sets `AI_MODE` to `practice` so previews never call the Claude API.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Client and Worker with hot reload |
| `pnpm test` | Unit tests (rules engine, rooms, limits) |
| `pnpm typecheck` | TypeScript checks for every package |
| `pnpm build` | Builds the client and dry-runs the Worker bundle |
| `pnpm run deploy` | Builds and deploys to Cloudflare |

## Layout

```
packages/shared   Rules engine, types, word list, wire protocol (used by both sides)
packages/server   Cloudflare Worker: API, GardenRoom and Guard Durable Objects, AI Gardener
packages/client   React + Vite UI
```

Key ideas:

- **The server is authoritative.** Only the room's Durable Object holds both sides of the key. Each player receives `viewFor(state, seat)`, so a browser never sees the partner's side.
- **Rules are pure functions** in `packages/shared/src/game.ts`, driven by a `RulesConfig` object (`packages/shared/src/rules.ts`). Variants such as bigger boards or hit points are config changes.
- **Room logic is transport-free** (`packages/server/src/room.ts`) and unit-tested; the Durable Object (`src/durable/gardenRoom.ts`) only adds storage and WebSockets.
- **Game language and interface language are separate.** The room's language sets the words (`packages/shared/src/words.ts`); interface text lives in `packages/client/src/i18n/messages.ts`, and server errors travel as codes (`packages/shared/src/problems.ts`) that each browser shows in its own language.
- **The API key stays on the server** as a Worker secret. The client never talks to the Claude API.
