// Round-robin leaderboard and bot version comparison runners.

import { runDuel } from './engine.js';
import { BUILT_IN_BOTS } from './bots.js';

export const DEFAULT_TOURNAMENT_SEEDS = [42, 108, 777];

export function runRoundRobinLeaderboard(bots = BUILT_IN_BOTS, seeds = DEFAULT_TOURNAMENT_SEEDS) {
  const stats = new Map();
  for (const bot of bots) {
    stats.set(bot.id, {
      id: bot.id,
      name: bot.name,
      tagline: bot.tagline,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      leaguePoints: 0,
      totalScore: 0,
      avgScore: 0,
    });
  }

  const matches = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const botA = bots[i];
      const botB = bots[j];
      for (const seed of seeds) {
        const duel = runDuel(botA, botB, seed);
        const a = stats.get(botA.id);
        const b = stats.get(botB.id);
        a.played += 1;
        b.played += 1;
        a.totalScore += duel.totals.scoreA;
        b.totalScore += duel.totals.scoreB;

        if (duel.winner === 'A') {
          a.wins += 1;
          a.leaguePoints += 3;
          b.losses += 1;
        } else if (duel.winner === 'B') {
          b.wins += 1;
          b.leaguePoints += 3;
          a.losses += 1;
        } else {
          a.draws += 1;
          b.draws += 1;
          a.leaguePoints += 1;
          b.leaguePoints += 1;
        }

        matches.push({
          seed,
          botA: botA.name,
          botB: botB.name,
          scoreA: duel.totals.scoreA,
          scoreB: duel.totals.scoreB,
          winner: duel.winner,
          hash: duel.hash,
        });
      }
    }
  }

  const standings = [...stats.values()].map((row) => ({
    ...row,
    avgScore: row.played > 0 ? +(row.totalScore / row.played).toFixed(1) : 0,
  }));

  standings.sort((x, y) => {
    if (y.leaguePoints !== x.leaguePoints) return y.leaguePoints - x.leaguePoints;
    if (y.avgScore !== x.avgScore) return y.avgScore - x.avgScore;
    return x.name.localeCompare(y.name);
  });

  return { seeds, standings, matches };
}

export function runVersionComparison(botX, botY, opponents, seeds = DEFAULT_TOURNAMENT_SEEDS) {
  const summary = {
    botX: { id: botX.id, name: botX.name, wins: 0, draws: 0, losses: 0, totalScore: 0 },
    botY: { id: botY.id, name: botY.name, wins: 0, draws: 0, losses: 0, totalScore: 0 },
  };
  const byOpponent = [];
  const changedOrders = [];

  for (const opp of opponents) {
    let xOppScore = 0;
    let yOppScore = 0;
    let xOppWins = 0;
    let yOppWins = 0;

    for (const seed of seeds) {
      const duelX = runDuel(botX, opp, seed);
      const duelY = runDuel(botY, opp, seed);

      summary.botX.totalScore += duelX.totals.scoreA;
      summary.botY.totalScore += duelY.totals.scoreA;
      xOppScore += duelX.totals.scoreA;
      yOppScore += duelY.totals.scoreA;

      if (duelX.winner === 'A') { summary.botX.wins++; xOppWins++; }
      else if (duelX.winner === 'DRAW') summary.botX.draws++;
      else summary.botX.losses++;

      if (duelY.winner === 'A') { summary.botY.wins++; yOppWins++; }
      else if (duelY.winner === 'DRAW') summary.botY.draws++;
      else summary.botY.losses++;

      for (let legIdx = 0; legIdx < 2; legIdx++) {
        const turnsX = duelX.legs[legIdx].turns;
        const turnsY = duelY.legs[legIdx].turns;
        for (let k = 0; k < turnsX.length; k++) {
          const tx = turnsX[k];
          const ty = turnsY[k];
          const xWon = tx.winnerBotId === botX.id;
          const yWon = ty.winnerBotId === botY.id;
          const xProfit = xWon ? tx.profit : 0;
          const yProfit = yWon ? ty.profit : 0;
          if (xWon !== yWon || xProfit !== yProfit) {
            const xBid = legIdx === 0 ? tx.seat1Bid : tx.seat2Bid;
            const yBid = legIdx === 0 ? ty.seat1Bid : ty.seat2Bid;
            changedOrders.push({
              seed,
              leg: legIdx + 1,
              orderIndex: tx.orderIndex,
              opponent: opp.name,
              size: tx.size,
              ceiling: tx.ceiling,
              cost: tx.cost,
              xBid,
              yBid,
              xWon,
              yWon,
              xProfit,
              yProfit,
              delta: yProfit - xProfit,
            });
          }
        }
      }
    }

    byOpponent.push({
      opponent: opp.name,
      xScore: xOppScore,
      yScore: yOppScore,
      delta: yOppScore - xOppScore,
      xWins: xOppWins,
      yWins: yOppWins,
      duels: seeds.length,
    });
  }

  return {
    seeds,
    summary,
    scoreDelta: summary.botY.totalScore - summary.botX.totalScore,
    byOpponent,
    changedOrders,
  };
}
