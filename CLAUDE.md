# Clueflower

Cooperative clue-and-guess word game with a garden theme. pnpm monorepo, TypeScript everywhere. Design doc: `docs/design.md` (keep it in sync with changes to rules, architecture or limits).

## Commands

- `pnpm dev`: Vite client (5173) + `wrangler dev` Worker (8787)
- `pnpm test`, `pnpm typecheck`, `pnpm build`: run across all packages
- `pnpm run deploy`: build and deploy to Cloudflare (never `pnpm deploy`, a pnpm built-in)

`wrangler.jsonc` and `.dev.vars` live at the repo root (Workers Builds runs `npx wrangler deploy` / `npx wrangler preview` there); the server package's scripts pass `--config ../../wrangler.jsonc`.

The server is a Cloudflare Worker (`packages/server/src/worker.ts`) with one `GardenRoomObject` Durable Object per room and a global `Guard` Durable Object for rate limits and the daily AI budget.

## Rules for changes

- Game rules live only in `packages/shared` as pure functions (no I/O, no clock, randomness via an injected `Rng`). Add a test in `game.test.ts` for every rule change.
- New tunable numbers go in `RulesConfig` with a default that keeps today's behaviour.
- Each Gardener sees only their own side of the key. Never send a player their partner's side: everything a client receives goes through `viewFor` / `RoomLogic.viewFor`.
- Keep room rules in `room.ts` (transport-free, tested); Durable Objects only add storage and sockets.
- Every Claude API request must pass the app-side budget check (`beforeRequest` hook). Validate all browser input with the zod schemas in `validation.ts`.
- The Anthropic SDK is used only in `packages/server/src/ai`. The API key must never reach the client.
- Two languages: the game language (card words and clues, chosen per room) and the interface language (per player, switchable anytime). Never hardcode display text: interface strings go in `client/src/i18n/messages.ts` and errors are `Problem` codes in `shared/src/problems.ts`, each with both English and French text. The server never sends display text.
- Theme vocabulary: players are Gardeners (each day one is the Clue Giver and the other the Seeker), cards are flowers, weeds and Amanitas; turns are days. Never use another game's name or assets.
