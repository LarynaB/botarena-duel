// BotArena UI controller: Live Arena, Deterministic Replay, Leaderboard, Version Comparison, and Developer JSON tools.

import { runDuel, INITIAL_CAPACITY, ORDERS_PER_LEG } from './engine.js';
import { BUILT_IN_BOTS, ALL_BOTS, getBotById } from './bots.js';
import { exportDuelLogJson, importDuelLogJson, explainOrderOutcome } from './replay.js';
import { runRoundRobinLeaderboard, runVersionComparison, DEFAULT_TOURNAMENT_SEEDS } from './tournament.js';

const state = {
  screen: 'arena',
  duel: null,
  arenaStep: 14,
  replayStep: 14,
  playTimer: null,
};

function allTurns(duel) {
  return [...duel.legs[0].turns, ...duel.legs[1].turns];
}

function botNameMap(duel) {
  return { [duel.botA.id]: duel.botA.name, [duel.botB.id]: duel.botB.name };
}

function populateSelect(selectEl, bots, defaultId) {
  selectEl.innerHTML = '';
  for (const bot of bots) {
    const opt = document.createElement('option');
    opt.value = bot.id;
    opt.textContent = bot.name;
    if (bot.id === defaultId) opt.selected = true;
    selectEl.appendChild(opt);
  }
}

function setScreen(screenName) {
  state.screen = screenName;
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === screenName);
  });
  document.querySelectorAll('.screen').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `screen-${screenName}`);
  });
  if (screenName === 'leaderboard') renderLeaderboard();
  if (screenName === 'compare') renderComparison();
  if (screenName === 'developer') renderDeveloperExport();
}

function loadDuel(botAId, botBId, seed, initialStep = 1) {
  const botA = getBotById(botAId);
  const botB = getBotById(botBId);
  state.duel = runDuel(botA, botB, seed);
  state.arenaStep = Math.max(1, Math.min(60, initialStep));
  state.replayStep = state.arenaStep;

  document.getElementById('arena-bot-a').value = botA.id;
  document.getElementById('arena-bot-b').value = botB.id;
  document.getElementById('arena-seed-input').value = String(state.duel.seed);
  document.getElementById('replay-bot-a').value = botA.id;
  document.getElementById('replay-bot-b').value = botB.id;
  document.getElementById('replay-seed-input').value = String(state.duel.seed);

  renderArena();
  renderReplay();
  renderDeveloperExport();
}

function renderScoreChart(duel, currentStep) {
  const el = document.getElementById('arena-score-chart');
  if (!el) return;
  const turns = allTurns(duel);
  const w = 1160;
  const h = 68;
  const ptsA = [];
  const ptsB = [];
  let maxScore = 10;
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    const sA = t.leg === 1 ? t.seat1ScoreAfter : duel.totals.leg1A + t.seat2ScoreAfter;
    const sB = t.leg === 1 ? t.seat2ScoreAfter : duel.totals.leg1B + t.seat1ScoreAfter;
    if (sA > maxScore) maxScore = sA;
    if (sB > maxScore) maxScore = sB;
    ptsA.push(sA);
    ptsB.push(sB);
  }
  const toX = (idx) => Math.round((idx / (turns.length - 1)) * (w - 20) + 10);
  const toY = (val) => Math.round(h - 10 - (val / maxScore) * (h - 20));
  const polyA = ptsA.slice(0, currentStep).map((v, i) => `${toX(i)},${toY(v)}`).join(' ');
  const polyB = ptsB.slice(0, currentStep).map((v, i) => `${toX(i)},${toY(v)}`).join(' ');
  const curX = toX(currentStep - 1);
  const midX = toX(29);

  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" aria-label="Cumulative Score Chart">
    <line x1="${midX}" y1="4" x2="${midX}" y2="${h - 4}" stroke="#334155" stroke-dasharray="4 4" stroke-width="1.5"/>
    <text x="${midX + 6}" y="14" fill="#94a3b8" font-size="11" font-weight="700">Leg 2 (Seats Swapped)</text>
    <polyline fill="none" stroke="#38bdf8" stroke-width="3" points="${polyA}"/>
    <polyline fill="none" stroke="#f59e0b" stroke-width="3" points="${polyB}"/>
    <line x1="${curX}" y1="4" x2="${curX}" y2="${h - 4}" stroke="#e2e8f0" stroke-width="1.5" opacity="0.65"/>
    <circle cx="${curX}" cy="${toY(ptsA[currentStep - 1])}" r="4.5" fill="#38bdf8"/>
    <circle cx="${curX}" cy="${toY(ptsB[currentStep - 1])}" r="4.5" fill="#f59e0b"/>
  </svg>`;
}

function renderBidScale(turn, names) {
  const el = document.getElementById('replay-bid-scale');
  if (!el) return;
  const w = 1140;
  const h = 44;
  const maxVal = Math.max(28, turn.ceiling + 2);
  const xOf = (v) => Math.round(30 + (v / maxVal) * (w - 60));
  const costX = xOf(turn.cost);
  const ceilX = xOf(turn.ceiling);
  const s1Pin = turn.seat1Bid !== null
    ? `<circle cx="${xOf(turn.seat1Bid)}" cy="22" r="7" fill="#38bdf8"/><text x="${xOf(turn.seat1Bid)}" y="11" text-anchor="middle" fill="#38bdf8" font-size="11" font-weight="800">${names[turn.seat1BotId]}: ${turn.seat1Bid}</text>`
    : '';
  const s2Pin = turn.seat2Bid !== null
    ? `<circle cx="${xOf(turn.seat2Bid)}" cy="22" r="7" fill="#f59e0b"/><text x="${xOf(turn.seat2Bid)}" y="41" text-anchor="middle" fill="#f59e0b" font-size="11" font-weight="800">${names[turn.seat2BotId]}: ${turn.seat2Bid}</text>`
    : '';
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" aria-label="Bid Range Scale">
    <line x1="30" y1="22" x2="${w - 30}" y2="22" stroke="#263354" stroke-width="6" stroke-linecap="round"/>
    <line x1="${costX}" y1="22" x2="${Math.max(costX, ceilX)}" y2="22" stroke="#22c55e" stroke-width="6" opacity="0.55"/>
    <line x1="${costX}" y1="12" x2="${costX}" y2="32" stroke="#f43f5e" stroke-width="2.5"/>
    <text x="${costX - 6}" y="40" text-anchor="end" fill="#f43f5e" font-size="11" font-weight="700">Cost ${turn.cost}</text>
    <line x1="${ceilX}" y1="12" x2="${ceilX}" y2="32" stroke="#22c55e" stroke-width="2.5"/>
    <text x="${ceilX + 6}" y="40" text-anchor="start" fill="#22c55e" font-size="11" font-weight="700">Ceil ${turn.ceiling}</text>
    ${s1Pin}${s2Pin}
  </svg>`;
}

function renderArena() {
  const duel = state.duel;
  const turns = allTurns(duel);
  const turn = turns[state.arenaStep - 1];
  const names = botNameMap(duel);

  document.getElementById('arena-seed-display').textContent = String(duel.seed);
  document.getElementById('arena-hash-display').textContent = duel.hash;
  document.getElementById('arena-step-pill').textContent = `Leg ${turn.leg} · Order ${turn.orderIndex} / ${ORDERS_PER_LEG}`;
  document.getElementById('arena-leg-kicker').textContent = `LEG ${turn.leg} OF 2 · ORDER #${turn.orderIndex}`;

  const aIsSeat1 = turn.leg === 1;
  document.getElementById('arena-a-seat').textContent = aIsSeat1 ? 'SEAT 1 (TIE PRIORITY)' : 'SEAT 2';
  document.getElementById('arena-b-seat').textContent = aIsSeat1 ? 'SEAT 2' : 'SEAT 1 (TIE PRIORITY)';
  document.getElementById('arena-a-name').textContent = duel.botA.name;
  document.getElementById('arena-b-name').textContent = duel.botB.name;

  const leg1Done = turn.leg === 2;
  const leg1A = leg1Done ? duel.totals.leg1A : turn.seat1ScoreAfter;
  const leg1B = leg1Done ? duel.totals.leg1B : turn.seat2ScoreAfter;
  const leg2A = leg1Done ? turn.seat2ScoreAfter : 0;
  const leg2B = leg1Done ? turn.seat1ScoreAfter : 0;

  const totalA = leg1A + leg2A;
  const totalB = leg1B + leg2B;
  const capA = aIsSeat1 ? turn.seat1CapAfter : turn.seat2CapAfter;
  const capB = aIsSeat1 ? turn.seat2CapAfter : turn.seat1CapAfter;
  const bidA = aIsSeat1 ? turn.seat1Bid : turn.seat2Bid;
  const bidB = aIsSeat1 ? turn.seat2Bid : turn.seat1Bid;
  const noteA = aIsSeat1 ? turn.seat1Reason : turn.seat2Reason;
  const noteB = aIsSeat1 ? turn.seat2Reason : turn.seat1Reason;

  document.getElementById('arena-a-score').textContent = String(totalA);
  document.getElementById('arena-b-score').textContent = String(totalB);
  document.getElementById('arena-a-cap').textContent = `${capA} / ${INITIAL_CAPACITY}`;
  document.getElementById('arena-b-cap').textContent = `${capB} / ${INITIAL_CAPACITY}`;
  document.getElementById('arena-a-cap-bar').style.width = `${(capA / INITIAL_CAPACITY) * 100}%`;
  document.getElementById('arena-b-cap-bar').style.width = `${(capB / INITIAL_CAPACITY) * 100}%`;
  document.getElementById('arena-a-bid').textContent = bidA === null ? 'PASS' : `${bidA} pts`;
  document.getElementById('arena-b-bid').textContent = bidB === null ? 'PASS' : `${bidB} pts`;
  document.getElementById('arena-a-note').textContent = noteA;
  document.getElementById('arena-b-note').textContent = noteB;

  document.getElementById('arena-order-size').textContent = `${turn.size} u`;
  document.getElementById('arena-order-cost').textContent = `${turn.cost} pts`;
  document.getElementById('arena-order-ceiling').textContent = `${turn.ceiling} pts`;
  document.getElementById('arena-outcome-banner').textContent = explainOrderOutcome(turn, names);
  document.getElementById('arena-leg1-score').textContent = `${leg1A} – ${leg1B}`;
  document.getElementById('arena-leg2-score').textContent = `${leg2A} – ${leg2B}`;

  renderScoreChart(duel, state.arenaStep);

  const tbody = document.getElementById('arena-history-body');
  tbody.innerHTML = '';
  const start = Math.max(0, state.arenaStep - 4);
  const recent = turns.slice(start, state.arenaStep).reverse();
  for (const t of recent) {
    const tr = document.createElement('tr');
    if (t.step === state.arenaStep) tr.className = 'row-active';
    const wName = t.winnerBotId ? names[t.winnerBotId] : 'None';
    tr.innerHTML = `
      <td>L${t.leg}</td><td>#${t.orderIndex}</td><td>${t.size}u</td><td>${t.cost}</td><td>${t.ceiling}</td>
      <td>${t.seat1Bid === null ? 'PASS' : t.seat1Bid}</td>
      <td>${t.seat2Bid === null ? 'PASS' : t.seat2Bid}</td>
      <td><strong>${wName}</strong></td>
      <td class="${t.profit > 0 ? 'pos' : ''}">${t.profit > 0 ? '+' + t.profit : '0'}</td>
    `;
    tbody.appendChild(tr);
  }
}

function renderReplay() {
  const duel = state.duel;
  const turns = allTurns(duel);
  const turn = turns[state.replayStep - 1];
  const names = botNameMap(duel);

  document.getElementById('replay-seed-display').textContent = String(duel.seed);
  document.getElementById('replay-hash-display').textContent = duel.hash;
  document.getElementById('replay-slider').value = String(state.replayStep);
  document.getElementById('replay-step-pill').textContent = `Step ${turn.step} / 60 (Leg ${turn.leg} · Order ${turn.orderIndex})`;
  document.getElementById('replay-why-text').textContent = explainOrderOutcome(turn, names);
  renderBidScale(turn, names);
  document.getElementById('replay-metrics').innerHTML = `
    <span>Size: <strong>${turn.size} u</strong></span>
    <span>Cost: <strong>${turn.cost} pts</strong></span>
    <span>Ceiling: <strong>${turn.ceiling} pts</strong></span>
    <span>Seat 1 (${names[turn.seat1BotId]}): <strong>${turn.seat1Bid ?? 'PASS'}</strong> (${turn.seat1CapAfter} cap left)</span>
    <span>Seat 2 (${names[turn.seat2BotId]}): <strong>${turn.seat2Bid ?? 'PASS'}</strong> (${turn.seat2CapAfter} cap left)</span>
  `;
  document.getElementById('replay-final-summary').textContent =
    `Final: ${duel.botA.name} ${duel.totals.scoreA} – ${duel.totals.scoreB} ${duel.botB.name} (${duel.winner === 'DRAW' ? 'DRAW' : (duel.winner === 'A' ? duel.botA.name : duel.botB.name) + ' wins'})`;

  const tbody = document.getElementById('replay-table-body');
  tbody.innerHTML = '';
  const windowStart = Math.max(0, state.replayStep - 4);
  const windowEnd = Math.min(turns.length, windowStart + 9);
  for (let i = windowStart; i < windowEnd; i++) {
    const t = turns[i];
    const tr = document.createElement('tr');
    if (t.step === state.replayStep) tr.className = 'row-active';
    tr.style.cursor = 'pointer';
    tr.addEventListener('click', () => {
      state.replayStep = t.step;
      renderReplay();
    });
    const wName = t.winnerBotId ? names[t.winnerBotId] : 'None';
    tr.innerHTML = `
      <td>${t.step}</td><td>L${t.leg}</td><td>#${t.orderIndex}</td><td>${t.size}u</td><td>${t.cost}</td><td>${t.ceiling}</td>
      <td>${t.seat1Bid ?? 'PASS'}</td><td>${t.seat2Bid ?? 'PASS'}</td>
      <td><strong>${wName}</strong></td>
      <td class="${t.profit > 0 ? 'pos' : ''}">${t.profit > 0 ? '+' + t.profit : '0'}</td>
      <td>${t.seat1CapAfter} / ${t.seat2CapAfter}</td>
    `;
    tbody.appendChild(tr);
  }
}

function renderLeaderboard() {
  const result = runRoundRobinLeaderboard(BUILT_IN_BOTS, DEFAULT_TOURNAMENT_SEEDS);
  document.getElementById('lb-seeds').textContent = result.seeds.join(', ');

  const standingsBody = document.getElementById('lb-standings-body');
  standingsBody.innerHTML = '';
  result.standings.forEach((row, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>#${idx + 1}</strong></td>
      <td><strong>${row.name}</strong></td>
      <td class="muted">${row.tagline}</td>
      <td>${row.played}</td>
      <td class="pos">${row.wins}</td>
      <td>${row.draws}</td>
      <td class="neg">${row.losses}</td>
      <td><strong>${row.leaguePoints}</strong></td>
      <td>${row.avgScore}</td>
    `;
    standingsBody.appendChild(tr);
  });

  const matchesBody = document.getElementById('lb-matches-body');
  matchesBody.innerHTML = '';
  result.matches.slice(0, 9).forEach((m) => {
    const tr = document.createElement('tr');
    const winLabel = m.winner === 'DRAW' ? 'Draw' : (m.winner === 'A' ? m.botA : m.botB);
    tr.innerHTML = `
      <td>${m.seed}</td><td>${m.botA}</td><td><strong>${m.scoreA}</strong></td>
      <td><strong>${m.scoreB}</strong></td><td>${m.botB}</td><td>${winLabel}</td>
      <td><code>${m.hash}</code></td>
    `;
    matchesBody.appendChild(tr);
  });
}

function renderComparison() {
  const botX = getBotById(document.getElementById('cmp-bot-x').value);
  const botY = getBotById(document.getElementById('cmp-bot-y').value);
  const opponents = BUILT_IN_BOTS.filter((b) => b.id !== botX.id && b.id !== botY.id).slice(0, 3);
  const cmp = runVersionComparison(botX, botY, opponents, DEFAULT_TOURNAMENT_SEEDS);

  const deltaClass = cmp.scoreDelta >= 0 ? 'pos' : 'neg';
  const deltaSign = cmp.scoreDelta >= 0 ? '+' : '';
  document.getElementById('cmp-summary-grid').innerHTML = `
    <div class="cmp-kpi"><div class="label">${cmp.summary.botX.name} (Version X)</div><div class="val">${cmp.summary.botX.totalScore} pts</div><div class="muted">${cmp.summary.botX.wins}W / ${cmp.summary.botX.draws}D / ${cmp.summary.botX.losses}L</div></div>
    <div class="cmp-kpi"><div class="label">${cmp.summary.botY.name} (Version Y)</div><div class="val">${cmp.summary.botY.totalScore} pts</div><div class="muted">${cmp.summary.botY.wins}W / ${cmp.summary.botY.draws}D / ${cmp.summary.botY.losses}L</div></div>
    <div class="cmp-kpi"><div class="label">SCORE DELTA (Y − X)</div><div class="val ${deltaClass}">${deltaSign}${cmp.scoreDelta} pts</div><div class="muted">${cmp.changedOrders.length} orders changed outcome</div></div>
  `;

  const oppBody = document.getElementById('cmp-opponents-body');
  oppBody.innerHTML = '';
  for (const row of cmp.byOpponent) {
    const tr = document.createElement('tr');
    const dc = row.delta >= 0 ? 'pos' : 'neg';
    tr.innerHTML = `
      <td><strong>${row.opponent}</strong></td>
      <td>${row.xScore}</td><td>${row.yScore}</td>
      <td class="${dc}">${row.delta >= 0 ? '+' : ''}${row.delta}</td>
      <td>${row.xWins}/${row.duels} vs ${row.yWins}/${row.duels}</td>
    `;
    oppBody.appendChild(tr);
  }

  document.getElementById('cmp-changed-count').textContent = `${cmp.changedOrders.length} changed orders (showing top 8)`;
  const chBody = document.getElementById('cmp-changed-body');
  chBody.innerHTML = '';
  for (const c of cmp.changedOrders.slice(0, 8)) {
    const tr = document.createElement('tr');
    const dc = c.delta >= 0 ? 'pos' : 'neg';
    tr.innerHTML = `
      <td>${c.seed}</td><td>L${c.leg}</td><td>#${c.orderIndex}</td><td>${c.opponent}</td>
      <td>${c.size}u / ${c.ceiling}</td>
      <td>${c.xBid ?? 'PASS'}</td><td>${c.yBid ?? 'PASS'}</td>
      <td>+${c.xProfit}</td><td>+${c.yProfit}</td>
      <td class="${dc}">${c.delta >= 0 ? '+' : ''}${c.delta}</td>
    `;
    chBody.appendChild(tr);
  }
}

function renderDeveloperExport() {
  if (!state.duel) return;
  document.getElementById('dev-json-area').value = exportDuelLogJson(state.duel);
}

function stopPlayback() {
  if (state.playTimer) {
    clearInterval(state.playTimer);
    state.playTimer = null;
    document.getElementById('arena-play-btn').textContent = '▶ Play';
  }
}

function init() {
  populateSelect(document.getElementById('arena-bot-a'), ALL_BOTS, 'sprint');
  populateSelect(document.getElementById('arena-bot-b'), ALL_BOTS, 'taktik');
  populateSelect(document.getElementById('replay-bot-a'), ALL_BOTS, 'sprint');
  populateSelect(document.getElementById('replay-bot-b'), ALL_BOTS, 'taktik');
  populateSelect(document.getElementById('cmp-bot-x'), ALL_BOTS, 'taktik');
  populateSelect(document.getElementById('cmp-bot-y'), ALL_BOTS, 'taktik-v2');

  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopPlayback();
      setScreen(btn.dataset.screen);
    });
  });

  document.getElementById('arena-run-btn').addEventListener('click', () => {
    stopPlayback();
    loadDuel(
      document.getElementById('arena-bot-a').value,
      document.getElementById('arena-bot-b').value,
      Number(document.getElementById('arena-seed-input').value),
      1,
    );
  });

  document.getElementById('arena-prev-btn').addEventListener('click', () => {
    stopPlayback();
    state.arenaStep = Math.max(1, state.arenaStep - 1);
    renderArena();
  });

  document.getElementById('arena-next-btn').addEventListener('click', () => {
    stopPlayback();
    state.arenaStep = Math.min(60, state.arenaStep + 1);
    renderArena();
  });

  document.getElementById('arena-end-btn').addEventListener('click', () => {
    stopPlayback();
    state.arenaStep = 60;
    renderArena();
  });

  document.getElementById('arena-play-btn').addEventListener('click', () => {
    if (state.playTimer) {
      stopPlayback();
      return;
    }
    document.getElementById('arena-play-btn').textContent = '⏸ Pause';
    state.playTimer = setInterval(() => {
      if (state.arenaStep >= 60) {
        stopPlayback();
        return;
      }
      state.arenaStep += 1;
      renderArena();
    }, 350);
  });

  document.getElementById('arena-open-replay-btn').addEventListener('click', () => {
    stopPlayback();
    state.replayStep = state.arenaStep;
    renderReplay();
    setScreen('replay');
  });

  document.getElementById('replay-export-btn').addEventListener('click', () => {
    renderDeveloperExport();
    setScreen('developer');
  });

  document.getElementById('replay-load-btn').addEventListener('click', () => {
    loadDuel(
      document.getElementById('replay-bot-a').value,
      document.getElementById('replay-bot-b').value,
      Number(document.getElementById('replay-seed-input').value),
      1,
    );
  });

  document.getElementById('replay-prev-btn').addEventListener('click', () => {
    state.replayStep = Math.max(1, state.replayStep - 1);
    renderReplay();
  });

  document.getElementById('replay-next-btn').addEventListener('click', () => {
    state.replayStep = Math.min(60, state.replayStep + 1);
    renderReplay();
  });

  document.getElementById('replay-slider').addEventListener('input', (e) => {
    state.replayStep = Number(e.target.value);
    renderReplay();
  });

  document.getElementById('lb-refresh-btn').addEventListener('click', renderLeaderboard);
  document.getElementById('cmp-run-btn').addEventListener('click', renderComparison);

  document.getElementById('dev-export-btn').addEventListener('click', () => {
    renderDeveloperExport();
    document.getElementById('dev-status').textContent = `Exported duel hash ${state.duel.hash}`;
  });

  document.getElementById('dev-import-btn').addEventListener('click', () => {
    const res = importDuelLogJson(document.getElementById('dev-json-area').value);
    const statusEl = document.getElementById('dev-status');
    if (!res.ok) {
      statusEl.textContent = `Import failed: ${res.error}`;
      statusEl.style.color = '#f43f5e';
      return;
    }
    state.duel = res.duelLog;
    state.arenaStep = 1;
    state.replayStep = 1;
    statusEl.textContent = `Verified & imported duel hash ${state.duel.hash}`;
    statusEl.style.color = '#22c55e';
    renderArena();
    renderReplay();
    setScreen('replay');
  });

  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || 42);
  const step = Number(params.get('step') || 18);
  const botA = params.get('a') || 'sprint';
  const botB = params.get('b') || 'taktik';
  const screen = params.get('screen') || 'arena';

  loadDuel(botA, botB, seed, step);
  setScreen(screen);
}

init();
