# BotArena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/LarynaB/botarena-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/LarynaB/botarena-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A replayable, deterministic browser duel arena for autonomous bots competing in **sealed-bid delivery orders**, built for [make.fun's Build BotArena bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

## How to Open

No build step is required. Serve the static `game/` directory with the included Node 22 server:

```bash
node serve.ts
```

Then open `http://localhost:8080` in desktop Chrome. Everything runs locally with zero network requests.

## Sealed-Bid Delivery Rules

- **30 delivery orders** per leg; each order has `size` in `1..5` capacity units and `ceiling` in `8..28` points.
- Each bot starts each leg with **24 capacity units**.
- Cost is **3 points per capacity unit** (`cost = 3 * size`).
- A bid is valid only if it is an integer strictly above `cost`, not above `ceiling`, and the bot has `remainingCapacity >= size`.
- The **lowest valid bid** wins the order. Equal valid bids break by fixed **Seat 1 priority**.
- The winner spends `size` capacity and earns `bid - cost`.
- Each 30-order sequence is played **twice** with seats swapped (Leg 1 and Leg 2, each starting at 24 capacity). Highest total score wins; equal totals are a draw.

## Bot Interface

A bot is a deterministic JavaScript object with a `decide(state)` function:

```js
export const MyBot = {
  id: 'my-bot',
  name: 'MyBot',
  tagline: 'Short strategy description',
  decide(state) {
    // Visible state:
    // { seed, leg, seat, orderIndex, totalOrders, remainingOrders,
    //   size, ceiling, cost, remainingCapacity, myScore }
    if (state.remainingCapacity < state.size) return null;
    const minValid = state.cost + 1;
    if (minValid > state.ceiling) return null;
    return Math.min(state.ceiling, state.cost + 2);
  },
};
```

## How to Add a Bot

1. Define your bot in `game/src/bots.js` using `createBot({ id, name, tagline, decide })`.
2. Add it to `BUILT_IN_BOTS` (to include it in the Round-Robin Leaderboard) or `ALL_BOTS` (for Arena, Replay, and Version Comparison).
3. Reload `game/index.html`.

## License

MIT — see [LICENSE](./LICENSE).
