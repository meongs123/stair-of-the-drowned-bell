// bot-sim.mjs — balance gate. Three party policies drive the real sim:
// random (legal noise), greedy (best damage/heal now, ignores the toll),
// optimal (greedy + leaves telegraphed tiles, focuses the boss, heals early).
// Usage: node tests/bot-sim.mjs [gamesPerBot]
import {
  createGame, activeUnit, reachableTiles, attackTargets, applyAttack,
  applyAbility, moveUnit, endTurn, damagePreview, tileHeight, isWater, key,
} from '../game/src/sim.js';
import { takeEnemyTurn } from '../game/src/ai.js';
import { GRID_W, GRID_H } from '../game/src/data.js';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cloneUnitAt(unit, x, y) {
  return { ...unit, x, y };
}

// Score every (destination, action) pair from the unit's current tile.
// We evaluate by temporarily moving the unit, reading targets, then restoring.
function bestPlan(state, unit, mode) {
  const origin = { x: unit.x, y: unit.y };
  const dests = [{ x: unit.x, y: unit.y, cost: 0 }, ...reachableTiles(state, unit).values()];
  const telegraph = new Set((state.telegraph?.tiles || []).map((t) => key(t.x, t.y)));
  let best = null;
  for (const dest of dests) {
    unit.x = dest.x; unit.y = dest.y;
    const actions = [{ kind: 'wait', score: 0 }];
    for (const target of attackTargets(state, unit, false)) {
      const prev = damagePreview(state, unit, target, unit.atk);
      let score = prev.amount * 2 + (target.hp <= prev.amount ? 26 : 0);
      if (mode === 'optimal' && target.job !== 'boss') score += 5;
      actions.push({ kind: 'attack', targetId: target.id, score });
    }
    if (unit.job === 'cleric') {
      for (const target of attackTargets(state, unit, true)) {
        const missing = target.maxHp - target.hp;
        if (missing > 4) actions.push({ kind: 'ability', targetId: target.id, score: Math.min(14, missing) * 1.9 + (mode === 'optimal' && target.hp < target.maxHp * 0.45 ? 12 : 0) });
      }
    } else if (unit.job === 'mage' && unit.abilityCd === 0) {
      for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
        const range = unit.abilityRange + Math.max(0, tileHeight(unit.x, unit.y) - tileHeight(tx, ty));
        if (Math.abs(tx - unit.x) + Math.abs(ty - unit.y) > range) continue;
        const hits = state.units.filter((t) => t.alive && t.side === 'enemy' && Math.abs(t.x - tx) <= 1 && Math.abs(t.y - ty) <= 1);
        if (!hits.length) continue;
        const score = hits.reduce((sum, t) => sum + damagePreview(state, unit, t, unit.abilityPower).amount * 2, 0);
        actions.push({ kind: 'nova', tx, ty, score });
      }
    } else {
      for (const target of attackTargets(state, unit, true)) {
        const prev = damagePreview(state, unit, target, unit.abilityPower);
        let score = prev.amount * 2 + (target.hp <= prev.amount ? 26 : 0) + 4;
        if (mode === 'optimal' && target.job !== 'boss') score += 5;
        actions.push({ kind: 'ability', targetId: target.id, score });
      }
    }
    for (const action of actions) {
      let score = action.score;
      score += tileHeight(dest.x, dest.y) * 2.2; // climb
      if (isWater(dest.x, dest.y)) score -= 7;
      // exposure: enemies that could hit this tile next
      for (const e of state.units) {
        if (!e.alive || e.side !== 'enemy') continue;
        const d = Math.abs(e.x - dest.x) + Math.abs(e.y - dest.y);
        if (d <= e.move + e.range) score -= e.atk * 0.55;
      }
      if (mode === 'optimal' && telegraph.has(key(dest.x, dest.y))) score -= 30;
      if (mode === 'optimal' && unit.job === 'cleric') score -= 2; // stay back a touch
      // approach: prefer destinations nearer the boss when not acting
      const bossU = state.units.find((u) => u.job === 'boss');
      if (action.kind === 'wait' && bossU.alive) {
        score -= (Math.abs(dest.x - bossU.x) + Math.abs(dest.y - bossU.y)) * 1.6;
      }
      if (!best || score > best.score) best = { dest, action, score };
    }
  }
  unit.x = origin.x; unit.y = origin.y;
  return best;
}

function partyTurn(state, unit, mode, rand) {
  if (mode === 'random') {
    const dests = [...reachableTiles(state, unit).values()];
    if (dests.length && rand() < 0.85) {
      const dest = dests[Math.floor(rand() * dests.length)];
      moveUnit(state, unit, dest.x, dest.y);
    }
    const targets = attackTargets(state, unit, false);
    if (targets.length && rand() < 0.8) {
      applyAttack(state, unit, targets[Math.floor(rand() * targets.length)]);
    }
    endTurn(state, unit.acted ? undefined : 'wait');
    return;
  }
  const plan = bestPlan(state, unit, mode);
  if (plan.dest.x !== unit.x || plan.dest.y !== unit.y) {
    moveUnit(state, unit, plan.dest.x, plan.dest.y);
  }
  const a = plan.action;
  if (a.kind === 'attack') {
    const target = state.units.find((u) => u.id === a.targetId);
    if (target && target.alive) applyAttack(state, unit, target);
  } else if (a.kind === 'ability') {
    const target = state.units.find((u) => u.id === a.targetId);
    if (target && target.alive) applyAbility(state, unit, target);
  } else if (a.kind === 'nova') {
    applyAbility(state, unit, { x: a.tx, y: a.ty });
  }
  endTurn(state, unit.acted ? undefined : (unit.moved ? 'move' : 'wait'));
}

export function playGame(seed, mode) {
  const state = createGame(seed);
  const rand = rng(seed * 7919 + mode.length);
  let guard = 0;
  while (state.phase === 'play' && guard++ < 400) {
    const unit = activeUnit(state);
    if (!unit) break;
    if (unit.side === 'enemy') takeEnemyTurn(state);
    else partyTurn(state, unit, mode, rand);
    state.events = [];
  }
  return state;
}

const games = parseInt(process.argv[2] || '300', 10);
for (const mode of ['random', 'greedy', 'optimal']) {
  let wins = 0, turns = 0, fallen = 0, aoe = 0;
  for (let i = 0; i < games; i++) {
    const s = playGame(10000 + i * 13, mode);
    if (s.phase === 'won') wins++;
    turns += s.turnCount;
    fallen += s.stats.partyFallen;
    aoe += s.stats.aoeHits;
  }
  console.log(
    `${mode.padEnd(8)} win ${(100 * wins / games).toFixed(1)}%  avgTurns ${(turns / games).toFixed(1)}`
    + `  avgFallen ${(fallen / games).toFixed(2)}  avgTollHits ${(aoe / games).toFixed(2)}  (${games} games)`,
  );
}
