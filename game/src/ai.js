// ai.js — enemy turns. The Warden alternates a telegraphed 3x3 toll with a
// hammer slam; husks chase the nearest climber, the acolyte snipes the hurt.
import {
  activeUnit, attackTargets, applyAttack, endTurn, moveUnit, reachableTiles,
  setTelegraph, manhattan, tileHeight, isWater, facingToward, damagePreview,
} from './sim.js';

function partyAlive(state) {
  return state.units.filter((u) => u.alive && u.side === 'party');
}

function bestMoveToward(state, unit, target) {
  const tiles = reachableTiles(state, unit);
  let best = null;
  for (const t of tiles.values()) {
    const d = Math.abs(t.x - target.x) + Math.abs(t.y - target.y);
    const inRange = d >= unit.minRange && d <= unit.range + Math.max(0, tileHeight(t.x, t.y) - tileHeight(target.x, target.y));
    const score = (inRange ? 100 : 0) - d * 4 + tileHeight(t.x, t.y) * 2 - (isWater(t.x, t.y) ? 6 : 0) - t.cost * 0.1;
    if (!best || score > best.score) best = { ...t, score };
  }
  return best;
}

function tryAttack(state, unit) {
  const targets = attackTargets(state, unit, false);
  if (!targets.length) return false;
  targets.sort((a, b) =>
    damagePreview(state, unit, b, unit.atk).amount - damagePreview(state, unit, a, unit.atk).amount
    || a.hp - b.hp);
  return applyAttack(state, unit, targets[0]);
}

export function takeEnemyTurn(state) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'enemy' || state.phase !== 'play') return;
  const party = partyAlive(state);
  if (!party.length) return;

  if (unit.job === 'boss') {
    unit.chargeCd--;
    if (unit.chargeCd <= 0 && !state.telegraph) {
      // Aim the toll at the densest knot of climbers.
      let best = party[0], bestCount = -1;
      for (const p of party) {
        const count = party.filter((q) => Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1).length;
        if (count > bestCount) { bestCount = count; best = p; }
      }
      setTelegraph(state, best.x, best.y);
      unit.chargeCd = 2;
      unit.facing = facingToward(unit, best);
      endTurn(state, 'act');
      return;
    }
    if (tryAttack(state, unit)) { endTurn(state); return; }
    const target = [...party].sort((a, b) => manhattan(unit, a) - manhattan(unit, b))[0];
    const dest = bestMoveToward(state, unit, target);
    if (dest) moveUnit(state, unit, dest.x, dest.y);
    tryAttack(state, unit);
    endTurn(state);
    return;
  }

  const target = unit.job === 'acolyte'
    ? [...party].sort((a, b) => a.hp - b.hp)[0]
    : [...party].sort((a, b) => manhattan(unit, a) - manhattan(unit, b) || a.hp - b.hp)[0];
  if (tryAttack(state, unit)) {
    // Ranged enemies step back after shooting if the party is close.
    if (unit.range > 1) {
      const dest = bestMoveToward(state, unit, target);
      if (dest && manhattan(dest, target) > manhattan(unit, target)) moveUnit(state, unit, dest.x, dest.y);
    }
    endTurn(state);
    return;
  }
  const dest = bestMoveToward(state, unit, target);
  if (dest) moveUnit(state, unit, dest.x, dest.y);
  tryAttack(state, unit);
  endTurn(state);
}
