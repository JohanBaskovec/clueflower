# Clueflower

Cooperative clue-and-guess word game with a garden theme. pnpm monorepo, TypeScript everywhere. Design doc: https://claude.ai/artifact/7Q2vwUfYA4GpSkXgKMP1g1

## Commands

- `pnpm dev`: server (3001) + client (5173)
- `pnpm test`, `pnpm typecheck`, `pnpm build`: run across all packages

## Rules for changes

- Game rules live only in `packages/shared` as pure functions (no I/O, no clock, randomness via an injected `Rng`). Add a test in `game.test.ts` for every rule change.
- New tunable numbers go in `RulesConfig` with a default that keeps today's behaviour.
- Never send hidden card kinds to the Seeker: everything a client receives goes through `viewFor` / `RoomManager.roomViewFor`.
- The Anthropic SDK is used only in `packages/server/src/ai`. The API key must never reach the client.
- Theme vocabulary: players are Gardeners (Clue Giver and Seeker), cards are flowers, weeds and the Amanita; turns are days. Never use another game's name or assets.
