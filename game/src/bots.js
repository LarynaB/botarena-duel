// Built-in deterministic bots and Bot Interface for BotArena.
// Every bot implements: { id, name, tagline, decide(state) => integer | null }

import { createSeededRng } from './engine.js';

export const BOT_INTERFACE = {
  signature: 'decide(state: OrderState) => number | null',
  stateFields: [
    'seed', 'leg', 'seat', 'orderIndex', 'totalOrders', 'remainingOrders',
    'size', 'ceiling', 'cost', 'remainingCapacity', 'myScore',
  ],
  returnContract: 'Return an integer bid strictly above cost (3 * size) and <= ceiling, or null to pass.',
};

export function createBot({ id, name, tagline, decide }) {
  return { id, name, tagline, decide };
}

export const SprintBot = createBot({
  id: 'sprint',
  name: 'Sprint',
  tagline: 'Aggressive volume bidder — bids near cost to capture orders early.',
  decide(state) {
    if (state.remainingCapacity < state.size) return null;
    const minValid = state.cost + 1;
    if (minValid > state.ceiling) return null;
    const margin = state.ceiling - state.cost;
    const bid = state.cost + Math.min(margin, state.size <= 2 ? 2 : 1);
    return Math.min(state.ceiling, Math.max(minValid, bid));
  },
});

export const MargeBot = createBot({
  id: 'marge',
  name: 'Marge',
  tagline: 'Margin-focused — targets high profit per capacity unit, passes thin orders.',
  decide(state) {
    if (state.remainingCapacity < state.size) return null;
    const minValid = state.cost + 1;
    if (minValid > state.ceiling) return null;
    const maxProfitPerUnit = (state.ceiling - state.cost) / state.size;
    if (maxProfitPerUnit < 1.5 && state.remainingOrders > 6) return null;
    const desired = Math.round(state.cost + (state.ceiling - state.cost) * 0.72);
    return Math.min(state.ceiling, Math.max(minValid, desired));
  },
});

export const TaktikBot = createBot({
  id: 'taktik',
  name: 'Taktik',
  tagline: 'Adaptive — scales bid aggressiveness by remaining capacity and orders left.',
  decide(state) {
    if (state.remainingCapacity < state.size) return null;
    const minValid = state.cost + 1;
    if (minValid > state.ceiling) return null;
    const margin = state.ceiling - state.cost;
    const scarcity = state.remainingOrders / Math.max(1, state.remainingCapacity);
    const ratio = scarcity > 1.8 ? 0.62 : scarcity > 1.1 ? 0.45 : 0.28;
    const bid = Math.round(state.cost + margin * ratio);
    return Math.min(state.ceiling, Math.max(minValid, bid));
  },
});

export const ZufallFixBot = createBot({
  id: 'zufall-fix',
  name: 'Zufall-fix',
  tagline: 'Seeded deterministic pseudo-random bidder within valid bounds.',
  decide(state) {
    if (state.remainingCapacity < state.size) return null;
    const minValid = state.cost + 1;
    if (minValid > state.ceiling) return null;
    const mix = ((state.seed * 73856093) ^ (state.leg * 19349663) ^ (state.orderIndex * 83492791) ^ (state.seat * 2654435761)) >>> 0;
    const rng = createSeededRng(mix);
    if (rng() < 0.12) return null;
    const span = state.ceiling - minValid;
    return minValid + Math.floor(rng() * (span + 1));
  },
});

export const TaktikV2Bot = createBot({
  id: 'taktik-v2',
  name: 'Taktik v2',
  tagline: 'Tuned adaptive bot — filters low-yield large orders and undercuts late.',
  decide(state) {
    if (state.remainingCapacity < state.size) return null;
    const minValid = state.cost + 1;
    if (minValid > state.ceiling) return null;
    const margin = state.ceiling - state.cost;
    const yieldPerUnit = margin / state.size;
    if (state.size >= 4 && yieldPerUnit < 2.0 && state.remainingOrders > 8) return null;
    const scarcity = state.remainingOrders / Math.max(1, state.remainingCapacity);
    const ratio = state.remainingOrders <= 5 ? 0.22 : scarcity > 1.7 ? 0.52 : 0.35;
    const bid = Math.floor(state.cost + Math.max(1, margin * ratio));
    return Math.min(state.ceiling, Math.max(minValid, bid));
  },
});

export const BUILT_IN_BOTS = [SprintBot, MargeBot, TaktikBot, ZufallFixBot];
export const VERSION_BOTS = [TaktikBot, TaktikV2Bot];
export const ALL_BOTS = [...BUILT_IN_BOTS, TaktikV2Bot];

export function getBotById(id) {
  return ALL_BOTS.find((b) => b.id === id) || BUILT_IN_BOTS[0];
}
