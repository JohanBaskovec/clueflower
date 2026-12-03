# Clueflower

A cooperative word-association game for the browser. Two Gardeners trade one-word clues to grow a garden of flowers, avoiding weeds and the deadly Amanita muscaria.

- **Solo**: play with an AI Gardener (Claude) as your partner.
- **Duo**: share a room link and play with a friend.

Design doc (rules, architecture, roadmap): https://claude.ai/artifact/7Q2vwUfYA4GpSkXgKMP1g1

## Getting started

Requires Node 22+ and pnpm 10 (`corepack enable` gives you pnpm).

```bash
pnpm install
pnpm dev
```

Open http://localhost:5173. The game server runs on port 3001; Vite proxies the WebSocket to it.

### Playing with Claude

Without an API key, the AI seat is filled by a practice bot (rule-abiding, but it picks at random). To play with Claude:

1. Create an API key at https://console.anthropic.com (a Claude.ai subscription does not cover API use).
2. Copy `.env.example` to `packages/server/.env` and set `ANTHROPIC_API_KEY`.
3. Restart `pnpm dev`. The server log says which AI Gardener is active.

Model and effort can be changed with `CLUEFLOWER_AI_MODEL` and `CLUEFLOWER_AI_EFFORT` (see `.env.example`).

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Server and client with hot reload |
| `pnpm test` | Unit tests (rules engine, rooms) |
| `pnpm typecheck` | TypeScript checks for every package |
| `pnpm build` | Production builds (`packages/*/dist`) |

## Layout

```
packages/shared   Rules engine, types, word list, Socket.IO protocol (used by both sides)
packages/server   Node + Socket.IO rooms, AI Gardener (Claude API or practice bot)
packages/client   React + Vite UI
```

Key ideas:

- **The server is authoritative.** Only the server holds the full key. Each player receives `viewFor(state, role)`, so the Seeker's browser never sees hidden card kinds.
- **Rules are pure functions** in `packages/shared/src/game.ts`, driven by a `RulesConfig` object (`packages/shared/src/rules.ts`). Variants such as bigger boards or hit points are config changes.
- **The API key stays on the server.** The client never talks to the Claude API.

## Deploying (later)

- Client: `pnpm --filter @clueflower/client build`, then host `packages/client/dist` on any static host. Set `VITE_SERVER_URL` at build time to the server's URL.
- Server: `pnpm --filter @clueflower/server build`, then `node packages/server/dist/index.js` on a host that supports WebSockets (Fly.io, Render, Railway). Set `CLIENT_ORIGIN` to the client's URL and `ANTHROPIC_API_KEY`.
