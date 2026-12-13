// sim.js — pure deterministic tactics simulation. No DOM, no canvas, no
// Math.random: the renderer only reads this state, and tests drive it headless.
import { GRID_W, GRID_H, HEIGHT, WATER, FLOOD_DAMAGE, RULES, JOBS, ENEMIES, PARTY_SPAWN, ENEMY_SPAWN, FACING_VEC } from './data.js';
import { seedState, nextRand } from './rng.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const tileHeight = (x, y) => HEIGHT[y][x];
export const isWater = (x, y) => WATER.has(key(x, y));
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(table, side, x, y) {
  return {
    id: nextId++, side, job: table.job, title: table.title, name: table.name,
    x, y, hp: table.hp, maxHp: table.hp, move: table.move, atk: table.atk,
    range: table.range, minRange: table.minRange, speed: table.speed,
    ability: table.ability, abilityPower: table.abilityPower, abilityRange: table.abilityRange,
    color: table.color, accent: table.accent,
    facing: side === 'party' ? 'N' : 'S', alive: true,
    nextAt: 0, moved: false, acted: false, chargeCd: 1, turnsTaken: 0, abilityCd: 0,
  };
}

export function createGame(seed = 7) {
  nextId = 1;
  const units = [];
  for (const s of PARTY_SPAWN) units.push(makeUnit(JOBS[s.job], 'party', s.x, s.y));
  for (const s of ENEMY_SPAWN) units.push(makeUnit(ENEMIES[s.job], 'enemy', s.x, s.y));
  for (const u of units) u.nextAt = Math.round(100 / u.speed);
  const state = {
    seed, rng: seedState(seed), units, tick: 0, turnCount: 0,
    activeId: null, phase: 'play', telegraph: null, enraged: false,
    log: ['Climb the stair. Silence the Bell Warden.'],
    events: [], stats: { damageDealt: 0, healed: 0, partyFallen: 0, aoeHits: 0 },
  };
  advanceToNext(state, true);
  return state;
}

export const unitById = (state, id) => state.units.find((u) => u.id === id);
export const activeUnit = (state) => unitById(state, state.activeId);
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y);
export const boss = (state) => state.units.find((u) => u.job === 'boss');

function pushLog(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}
function pushEvent(state, ev) { state.events.push(ev); }

// ---- movement: Dijkstra where climbing and flood water cost extra ----
export function reachableTiles(state, unit) {
  const best = new Map();
  const startK = key(unit.x, unit.y);
  best.set(startK, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const queue = [best.get(startK)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const dh = tileHeight(nx, ny) - tileHeight(cur.x, cur.y);
      if (dh > 1) continue; // a two-level cliff is not a step
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.id !== unit.id) continue;
      let step = 1;
      if (dh > 0) step += dh * RULES.climbCostPerLevel;
      if (isWater(nx, ny)) step += RULES.waterCost;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  best.delete(startK);
  return best;
}

export function facingToward(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'E' : 'W';
  return dy >= 0 ? 'S' : 'N';
}

export function moveUnit(state, unit, x, y) {
  if (state.phase !== 'play' || unit.id !== state.activeId || unit.moved) return false;
  const dest = reachableTiles(state, unit).get(key(x, y));
  if (!dest) return false;
  const prev = dest.path[dest.path.length - 2] || { x: unit.x, y: unit.y };
  unit.x = x; unit.y = y; unit.moved = true;
  unit.facing = facingToward(prev, { x, y });
  pushEvent(state, { type: 'move', unitId: unit.id, path: dest.path });
  return true;
}

// ---- damage: height and facing are the whole game ----
export function facingBonus(attacker, defender) {
  const [fx, fy] = FACING_VEC[defender.facing];
  const dx = attacker.x - defender.x, dy = attacker.y - defender.y;
  const along = dx * fx + dy * fy;
  const across = Math.abs(dx * fy - dy * fx);
  if (along < 0 && -along >= across) return { mult: RULES.backBonus, label: 'BACK +30%' };
  if (along > 0 && along >= across) return { mult: 0, label: '' };
  return { mult: RULES.sideBonus, label: 'SIDE +15%' };
}

export function heightBonus(attacker, defender) {
  const dh = tileHeight(attacker.x, attacker.y) - tileHeight(defender.x, defender.y);
  if (dh > 0) return { mult: dh * RULES.highGroundPerLevel, label: 'HIGH GROUND +' + dh * 15 + '%' };
  if (dh < 0) return { mult: -(-dh) * RULES.lowGroundPerLevel, label: 'LOW GROUND -' + (-dh) * 10 + '%' };
  return { mult: 0, label: '' };
}

export function effectiveRange(attacker, defender, baseRange) {
  if (baseRange <= 1) return baseRange;
  const dh = tileHeight(attacker.x, attacker.y) - tileHeight(defender.x, defender.y);
  return baseRange + Math.max(0, dh); // high ground shoots farther
}

export function damagePreview(state, attacker, defender, power) {
  const face = facingBonus(attacker, defender);
  const high = heightBonus(attacker, defender);
  const amount = Math.max(1, Math.round(power * (1 + face.mult + high.mult)));
  const labels = [face.label, high.label].filter(Boolean);
  return { amount, face, high, label: labels.join(' · ') };
}

function dealDamage(state, attacker, defender, power, sourceLabel) {
  const prev = damagePreview(state, attacker, defender, power);
  const variance = 0.9 + nextRand(state) * 0.2;
  const crit = nextRand(state) < RULES.critChance;
  let amount = Math.max(1, Math.round(prev.amount * variance * (crit ? RULES.critMult : 1)));
  defender.hp = Math.max(0, defender.hp - amount);
  if (attacker && attacker.side === 'party') state.stats.damageDealt += amount;
  const label = [crit ? 'CRIT!' : '', prev.label].filter(Boolean).join(' ');
  pushEvent(state, { type: 'damage', unitId: defender.id, x: defender.x, y: defender.y, amount, label });
  pushLog(state, `${attacker ? attacker.name : sourceLabel} hits ${defender.name} for ${amount}${label ? ' (' + label + ')' : ''}.`);
  if (defender.hp <= 0 && defender.alive) {
    defender.alive = false;
    if (defender.side === 'party') state.stats.partyFallen++;
    pushEvent(state, { type: 'death', unitId: defender.id, x: defender.x, y: defender.y });
    pushLog(state, `${defender.name} falls.`);
  }
  checkEnd(state);
  return amount;
}

export function attackTargets(state, unit, useAbility = false) {
  if (useAbility && unit.abilityCd > 0) return [];
  const baseRange = useAbility ? unit.abilityRange : unit.range;
  const minRange = useAbility ? (unit.job === 'archer' ? 2 : 1) : unit.minRange;
  return state.units.filter((t) => {
    if (!t.alive) return false;
    if (t.id === unit.id) return false;
    if (useAbility && unit.job === 'cleric') {
      return t.side === unit.side && manhattan(unit, t) <= baseRange;
    }
    if (t.side === unit.side) return false;
    const d = manhattan(unit, t);
    return d >= minRange && d <= effectiveRange(unit, t, baseRange);
  });
}

export function applyAttack(state, unit, target) {
  if (state.phase !== 'play' || unit.id !== state.activeId || unit.acted) return false;
  if (!attackTargets(state, unit, false).some((t) => t.id === target.id)) return false;
  unit.acted = true;
  unit.facing = facingToward(unit, target);
  dealDamage(state, unit, target, unit.atk, unit.name);
  return true;
}

export function applyAbility(state, unit, target) {
  if (state.phase !== 'play' || unit.id !== state.activeId || unit.acted || unit.abilityCd > 0) return false;
  if (unit.job === 'mage') {
    // Ember Nova targets a tile within range; target may be a unit or {x,y}.
    // High ground extends it like any ranged attack.
    const tx = target.x, ty = target.y;
    const range = unit.abilityRange + Math.max(0, tileHeight(unit.x, unit.y) - tileHeight(tx, ty));
    if (manhattan(unit, { x: tx, y: ty }) > range) return false;
    unit.acted = true;
    unit.abilityCd = 2;
    unit.facing = facingToward(unit, { x: tx, y: ty });
    pushEvent(state, { type: 'nova', x: tx, y: ty });
    pushLog(state, `${unit.name} casts Ember Nova.`);
    for (const t of [...state.units]) {
      if (t.alive && t.side !== unit.side && Math.abs(t.x - tx) <= 1 && Math.abs(t.y - ty) <= 1) {
        dealDamage(state, unit, t, unit.abilityPower, unit.name);
      }
    }
    return true;
  }
  if (!attackTargets(state, unit, true).some((t) => t.id === target.id)) return false;
  unit.acted = true;
  unit.abilityCd = 2;
  unit.facing = facingToward(unit, target);
  if (unit.job === 'cleric') {
    const healed = Math.min(unit.abilityPower, target.maxHp - target.hp);
    target.hp += healed;
    state.stats.healed += healed;
    pushEvent(state, { type: 'heal', unitId: target.id, x: target.x, y: target.y, amount: healed, label: 'MEND' });
    pushLog(state, `${unit.name} mends ${target.name} for ${healed}.`);
    return true;
  }
  dealDamage(state, unit, target, unit.abilityPower, unit.name);
  if (unit.job === 'knight' && target.alive) {
    target.nextAt += 16; // Shield Slam shoves the target down the timeline
    pushLog(state, `${target.name} is staggered — turn delayed.`);
  }
  if (unit.job === 'archer') {
    for (const t of [...state.units]) {
      if (t.alive && t.side !== unit.side && t.id !== target.id && manhattan(target, t) === 1) {
        dealDamage(state, unit, t, 5, unit.name);
      }
    }
  }
  return true;
}

// ---- timeline: speed decides who acts, Wait returns sooner ----
export function turnDelay(unit, mode) {
  const base = 100 / unit.speed;
  const factor = mode === 'wait' ? 0.6 : mode === 'move' ? 0.8 : mode === 'full' ? 1.1 : 1.0;
  return Math.max(3, Math.round(base * factor));
}

export function timelinePreview(state, count = 8) {
  // Next distinct units in speed order, active first: the ribbon a player reads.
  return state.units
    .filter((u) => u.alive)
    .sort((a, b) => {
      const at = a.id === state.activeId ? state.tick - 1 : a.nextAt;
      const bt = b.id === state.activeId ? state.tick - 1 : b.nextAt;
      return at - bt || b.speed - a.speed || a.id - b.id;
    })
    .slice(0, count)
    .map((u) => u.id);
}

export function endTurn(state, mode) {
  const unit = activeUnit(state);
  if (!unit || state.phase !== 'play') return;
  const m = mode || (unit.moved && unit.acted ? 'full' : unit.acted ? 'act' : unit.moved ? 'move' : 'wait');
  unit.nextAt = state.tick + turnDelay(unit, m);
  unit.turnsTaken++;
  state.turnCount++;
  advanceToNext(state, false);
}

function advanceToNext(state, first) {
  if (state.phase !== 'play') return;
  const alive = state.units.filter((u) => u.alive);
  alive.sort((a, b) => a.nextAt - b.nextAt || b.speed - a.speed || a.id - b.id);
  const next = alive[0];
  if (!next) return;
  state.tick = Math.max(state.tick, next.nextAt);
  state.activeId = next.id;
  next.moved = false;
  next.acted = false;
  if (next.abilityCd > 0) next.abilityCd--;
  if (!state.enraged && state.tick >= RULES.enrageTick) {
    state.enraged = true;
    const b = boss(state);
    if (b) b.atk += RULES.enrageAtk;
    pushLog(state, 'The bell tolls faster — the Warden is enraged (+5 ATK).');
    pushEvent(state, { type: 'enrage' });
  }
  if (first) return;
  // The telegraphed blast lands when the boss's next turn begins.
  if (next.job === 'boss' && state.telegraph) explodeTelegraph(state);
  if (state.phase !== 'play') return;
  if (next.alive && isWater(next.x, next.y)) {
    next.hp = Math.max(0, next.hp - FLOOD_DAMAGE);
    pushEvent(state, { type: 'damage', unitId: next.id, x: next.x, y: next.y, amount: FLOOD_DAMAGE, label: 'FLOOD' });
    pushLog(state, `${next.name} stands in the flood (-${FLOOD_DAMAGE}).`);
    if (next.hp <= 0) {
      next.alive = false;
      if (next.side === 'party') state.stats.partyFallen++;
      pushLog(state, `${next.name} falls.`);
      checkEnd(state);
      if (state.phase === 'play') advanceToNext(state, false);
    }
  }
}

export function setTelegraph(state, cx, cy) {
  const tiles = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = cx + dx, y = cy + dy;
    if (inBounds(x, y)) tiles.push({ x, y });
  }
  state.telegraph = { tiles, cx, cy };
  pushEvent(state, { type: 'telegraph', x: cx, y: cy });
  pushLog(state, 'TOLLING DOOM: the lit tiles blast on the Warden\'s next turn. Move!');
}

function explodeTelegraph(state) {
  const t = state.telegraph;
  state.telegraph = null;
  pushEvent(state, { type: 'explode', x: t.cx, y: t.cy, tiles: t.tiles });
  pushLog(state, 'The bell tolls — the lit tiles erupt!');
  const b = boss(state);
  for (const u of [...state.units]) {
    if (u.alive && u.side === 'party' && t.tiles.some((tile) => tile.x === u.x && tile.y === u.y)) {
      state.stats.aoeHits++;
      u.hp = Math.max(0, u.hp - RULES.bossAoeDamage);
      pushEvent(state, { type: 'damage', unitId: u.id, x: u.x, y: u.y, amount: RULES.bossAoeDamage, label: 'TOLLING DOOM' });
      pushLog(state, `${u.name} is caught in the toll (-${RULES.bossAoeDamage}).`);
      if (u.hp <= 0) {
        u.alive = false;
        state.stats.partyFallen++;
        pushLog(state, `${u.name} falls.`);
      }
    }
  }
  checkEnd(state);
}

export function checkEnd(state) {
  if (state.phase !== 'play') return;
  const b = boss(state);
  if (b && !b.alive) {
    state.phase = 'won';
    pushLog(state, 'The bell is silent. The stair is yours.');
  } else if (!state.units.some((u) => u.alive && u.side === 'party')) {
    state.phase = 'lost';
    pushLog(state, 'The party is swept from the stair.');
  }
}

export function stateHash(state) {
  return state.units.map((u) => [u.id, u.x, u.y, u.hp, u.alive ? 1 : 0, u.facing].join(':')).join('|')
    + '#' + state.tick + '#' + state.phase + '#' + state.turnCount;
}
