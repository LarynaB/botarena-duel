// Duel log export, import, hash verification, and human-readable turn explanations.

import { hashDuelLog } from './engine.js';

export function exportDuelLogJson(duelLog) {
  return JSON.stringify(duelLog, null, 2);
}

export function verifyDuelLogHash(duelLog) {
  if (!duelLog || typeof duelLog !== 'object') {
    return { ok: false, expected: null, actual: null, error: 'Invalid duel log object' };
  }
  const actual = hashDuelLog(duelLog);
  const expected = duelLog.hash || null;
  return {
    ok: expected === actual,
    expected,
    actual,
    error: expected === actual ? null : `Hash mismatch (file ${expected} vs computed ${actual})`,
  };
}

export function importDuelLogJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, duelLog: null, error: `JSON parse error: ${err.message}` };
  }
  if (!parsed || parsed.version !== 'botarena/v1' || !Array.isArray(parsed.legs) || parsed.legs.length !== 2) {
    return { ok: false, duelLog: null, error: 'Not a valid botarena/v1 duel log' };
  }
  const verification = verifyDuelLogHash(parsed);
  if (!verification.ok) {
    return { ok: false, duelLog: null, error: verification.error };
  }
  return { ok: true, duelLog: parsed, error: null };
}

export function explainOrderOutcome(turn, botNames) {
  const s1Name = botNames[turn.seat1BotId] || turn.seat1BotId;
  const s2Name = botNames[turn.seat2BotId] || turn.seat2BotId;
  if (turn.winnerSeat === 0) {
    if (turn.ceiling <= turn.cost) {
      return `No winner: ceiling ${turn.ceiling} <= cost ${turn.cost} (no valid bid possible).`;
    }
    return `No winner: ${s1Name} (${turn.seat1Reason}) and ${s2Name} (${turn.seat2Reason}).`;
  }
  const winnerName = turn.winnerSeat === 1 ? s1Name : s2Name;
  const loserName = turn.winnerSeat === 1 ? s2Name : s1Name;
  const loserBid = turn.winnerSeat === 1 ? turn.seat2Bid : turn.seat1Bid;
  const loserReason = turn.winnerSeat === 1 ? turn.seat2Reason : turn.seat1Reason;

  if (turn.resolution === 'lower-bid') {
    return `${winnerName} won with lower bid ${turn.winningBid} vs ${loserName}'s ${loserBid} (cost ${turn.cost}, profit +${turn.profit}).`;
  }
  if (turn.resolution === 'seat1-tiebreak') {
    return `${winnerName} won tie at bid ${turn.winningBid} via fixed Seat 1 priority (cost ${turn.cost}, profit +${turn.profit}).`;
  }
  return `${winnerName} won as only valid bidder at ${turn.winningBid} (${loserName}: ${loserReason}; profit +${turn.profit}).`;
}
