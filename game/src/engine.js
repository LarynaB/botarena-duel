// BotArena deterministic sealed-bid delivery-order duel engine.
// Rules:
// - 30 delivery orders per leg, each size 1..5 capacity units, price ceiling 8..28 points.
// - Each bot starts each leg with 24 capacity units.
// - Cost is 3 points per capacity unit. Valid bid: integer, bid > 3 * size, bid <= ceiling, capacity >= size.
// - Lowest valid bid wins; equal valid bids break by fixed Seat 1 priority.
// - Winner spends `size` capacity and earns `bid - 3 * size`.
// - Same 30 orders played twice with seats swapped (Leg 1: A=Seat 1, B=Seat 2; Leg 2: B=Seat 1, A=Seat 2).

export const ORDERS_PER_LEG = 30;
export const INITIAL_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const MIN_ORDER_SIZE = 1;
export const MAX_ORDER_SIZE = 5;
export const MIN_CEILING = 8;
export const MAX_CEILING = 28;
export const TIE_BREAK_SEAT = 1;

export function createSeededRng(seed) {
  let state = (Number(seed) >>> 0) || 1;
  return function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

export function generateOrders(seed) {
  const rng = createSeededRng(seed);
  const orders = [];
  for (let i = 1; i <= ORDERS_PER_LEG; i++) {
    const size = randInt(rng, MIN_ORDER_SIZE, MAX_ORDER_SIZE);
    const ceiling = randInt(rng, MIN_CEILING, MAX_CEILING);
    orders.push({
      orderIndex: i,
      size,
      ceiling,
      cost: size * COST_PER_UNIT,
    });
  }
  return orders;
}

export function validateBid(rawBid, order, remainingCapacity) {
  if (rawBid === null || rawBid === undefined) {
    return { valid: false, bid: null, reason: 'pass' };
  }
  if (typeof rawBid !== 'number' || !Number.isInteger(rawBid)) {
    return { valid: false, bid: rawBid, reason: 'non-integer bid' };
  }
  if (remainingCapacity < order.size) {
    return { valid: false, bid: rawBid, reason: `insufficient capacity (${remainingCapacity} < ${order.size})` };
  }
  if (rawBid <= order.cost) {
    return { valid: false, bid: rawBid, reason: `bid ${rawBid} <= cost ${order.cost}` };
  }
  if (rawBid > order.ceiling) {
    return { valid: false, bid: rawBid, reason: `bid ${rawBid} > ceiling ${order.ceiling}` };
  }
  return { valid: true, bid: rawBid, reason: 'valid' };
}

export function resolveOrder(order, seat1Bid, seat2Bid, seat1Cap, seat2Cap) {
  const v1 = validateBid(seat1Bid, order, seat1Cap);
  const v2 = validateBid(seat2Bid, order, seat2Cap);

  let winnerSeat = 0;
  let winningBid = null;
  let profit = 0;
  let resolution = 'no-winner';

  if (v1.valid && v2.valid) {
    if (v1.bid < v2.bid) {
      winnerSeat = 1;
      winningBid = v1.bid;
      profit = v1.bid - order.cost;
      resolution = 'lower-bid';
    } else if (v2.bid < v1.bid) {
      winnerSeat = 2;
      winningBid = v2.bid;
      profit = v2.bid - order.cost;
      resolution = 'lower-bid';
    } else {
      winnerSeat = TIE_BREAK_SEAT;
      winningBid = v1.bid;
      profit = v1.bid - order.cost;
      resolution = 'seat1-tiebreak';
    }
  } else if (v1.valid) {
    winnerSeat = 1;
    winningBid = v1.bid;
    profit = v1.bid - order.cost;
    resolution = 'only-valid';
  } else if (v2.valid) {
    winnerSeat = 2;
    winningBid = v2.bid;
    profit = v2.bid - order.cost;
    resolution = 'only-valid';
  }

  return {
    seat1: v1,
    seat2: v2,
    winnerSeat,
    winningBid,
    profit,
    resolution,
  };
}

function fnv1aHex(str) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function hashDuelLog(duelLog) {
  const canonical = JSON.stringify({
    version: duelLog.version,
    seed: duelLog.seed,
    botA: duelLog.botA.id,
    botB: duelLog.botB.id,
    legs: duelLog.legs,
    totals: duelLog.totals,
    winner: duelLog.winner,
  });
  return fnv1aHex(canonical).slice(0, 10).toUpperCase();
}

function runLeg(legNumber, orders, seat1Bot, seat2Bot, seed) {
  let seat1Cap = INITIAL_CAPACITY;
  let seat2Cap = INITIAL_CAPACITY;
  let seat1Score = 0;
  let seat2Score = 0;
  const turns = [];

  for (let idx = 0; idx < orders.length; idx++) {
    const order = orders[idx];
    const remainingOrders = orders.length - idx;
    const seat1State = {
      seed,
      leg: legNumber,
      seat: 1,
      orderIndex: order.orderIndex,
      totalOrders: orders.length,
      remainingOrders,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      remainingCapacity: seat1Cap,
      myScore: seat1Score,
    };
    const seat2State = {
      seed,
      leg: legNumber,
      seat: 2,
      orderIndex: order.orderIndex,
      totalOrders: orders.length,
      remainingOrders,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      remainingCapacity: seat2Cap,
      myScore: seat2Score,
    };

    const rawBid1 = seat1Bot.decide(seat1State);
    const rawBid2 = seat2Bot.decide(seat2State);
    const outcome = resolveOrder(order, rawBid1, rawBid2, seat1Cap, seat2Cap);

    if (outcome.winnerSeat === 1) {
      seat1Cap -= order.size;
      seat1Score += outcome.profit;
    } else if (outcome.winnerSeat === 2) {
      seat2Cap -= order.size;
      seat2Score += outcome.profit;
    }

    turns.push({
      step: (legNumber - 1) * ORDERS_PER_LEG + order.orderIndex,
      leg: legNumber,
      orderIndex: order.orderIndex,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      seat1BotId: seat1Bot.id,
      seat2BotId: seat2Bot.id,
      seat1Bid: outcome.seat1.bid,
      seat1Valid: outcome.seat1.valid,
      seat1Reason: outcome.seat1.reason,
      seat2Bid: outcome.seat2.bid,
      seat2Valid: outcome.seat2.valid,
      seat2Reason: outcome.seat2.reason,
      winnerSeat: outcome.winnerSeat,
      winnerBotId: outcome.winnerSeat === 1 ? seat1Bot.id : outcome.winnerSeat === 2 ? seat2Bot.id : null,
      winningBid: outcome.winningBid,
      profit: outcome.profit,
      resolution: outcome.resolution,
      seat1CapAfter: seat1Cap,
      seat2CapAfter: seat2Cap,
      seat1ScoreAfter: seat1Score,
      seat2ScoreAfter: seat2Score,
    });
  }

  return {
    leg: legNumber,
    seat1BotId: seat1Bot.id,
    seat2BotId: seat2Bot.id,
    seat1Score,
    seat2Score,
    seat1CapLeft: seat1Cap,
    seat2CapLeft: seat2Cap,
    turns,
  };
}

export function runDuel(botA, botB, rawSeed) {
  const seed = Number.isFinite(Number(rawSeed)) ? Math.floor(Number(rawSeed)) : 42;
  const orders = generateOrders(seed);

  const leg1 = runLeg(1, orders, botA, botB, seed);
  const leg2 = runLeg(2, orders, botB, botA, seed);

  const scoreA = leg1.seat1Score + leg2.seat2Score;
  const scoreB = leg1.seat2Score + leg2.seat1Score;
  const winner = scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : 'DRAW';

  const duelLog = {
    version: 'botarena/v1',
    seed,
    tieBreakRule: 'Seat 1 priority on equal valid bids',
    botA: { id: botA.id, name: botA.name, tagline: botA.tagline },
    botB: { id: botB.id, name: botB.name, tagline: botB.tagline },
    orders,
    legs: [leg1, leg2],
    totals: {
      scoreA,
      scoreB,
      leg1A: leg1.seat1Score,
      leg1B: leg1.seat2Score,
      leg2A: leg2.seat2Score,
      leg2B: leg2.seat1Score,
    },
    winner,
    hash: '',
  };
  duelLog.hash = hashDuelLog(duelLog);
  return duelLog;
}
