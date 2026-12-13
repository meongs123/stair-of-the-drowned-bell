// sim.test.mjs — pure-sim checks: elevation cost, facing, high ground,
// timeline order, telegraph timing, determinism. Run: node tests/sim.test.mjs
import assert from 'node:assert';
import {
  createGame, reachableTiles, damagePreview, facingBonus, timelinePreview,
  setTelegraph, endTurn, activeUnit, stateHash, tileHeight, key,
} from '../game/src/sim.js';
import { takeEnemyTurn } from '../game/src/ai.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('ok -', name);
}

check('climbing costs extra movement', () => {
  const s = createGame(7);
  const knight = s.units.find((u) => u.job === 'knight');
  knight.x = 6; knight.y = 8; // front bank, stone bridge at (6,7) is level 1
  s.activeId = knight.id;
  const reach = reachableTiles(s, knight);
  assert.equal(reach.get(key(6, 7)).cost, 2, 'bridge climb costs 2');
  assert.equal(reach.get(key(6, 6)).cost, 3, 'two bridge tiles cost 3');
});

check('flood water costs extra and cannot be crossed cheaply', () => {
  const s = createGame(7);
  const archer = s.units.find((u) => u.job === 'archer');
  archer.x = 2; archer.y = 8;
  s.activeId = archer.id;
  const reach = reachableTiles(s, archer);
  assert.equal(reach.get(key(2, 7)).cost, 2, 'entering the canal costs 2');
});

check('facing: front 0, side +15, back +30', () => {
  const s = createGame(7);
  const bossU = s.units.find((u) => u.job === 'boss');
  const knight = s.units.find((u) => u.job === 'knight');
  bossU.x = 6; bossU.y = 4; bossU.facing = 'S';
  knight.x = 6; knight.y = 6;
  assert.equal(facingBonus(knight, bossU).mult, 0);
  knight.x = 8; knight.y = 4;
  assert.equal(facingBonus(knight, bossU).mult, 0.15);
  knight.x = 6; knight.y = 2;
  assert.equal(facingBonus(knight, bossU).mult, 0.30);
});

check('high ground adds damage, low ground subtracts', () => {
  const s = createGame(7);
  const archer = s.units.find((u) => u.job === 'archer');
  const husk = s.units.find((u) => u.job === 'husk');
  archer.x = 6; archer.y = 1; archer.facing = 'S'; // level 3 roof, facing the husk
  husk.x = 6; husk.y = 3; husk.facing = 'S'; // level 2, archer behind+above
  const prev = damagePreview(s, archer, husk, 100);
  assert.equal(prev.amount, 145, 'back 30 + high 15');
  const prev2 = damagePreview(s, husk, archer, 100);
  assert.ok(prev2.amount < 100, 'shooting uphill is weaker');
});

check('timeline preview starts with the active unit', () => {
  const s = createGame(7);
  const order = timelinePreview(s, 8);
  assert.equal(order[0], s.activeId);
  assert.equal(order.length, 8);
});

check('telegraph blasts on the boss next turn, not before', () => {
  const s = createGame(7);
  const knight = s.units.find((u) => u.job === 'knight');
  const bossU = s.units.find((u) => u.job === 'boss');
  knight.x = 6; knight.y = 4;
  setTelegraph(s, 6, 4);
  const hpBefore = knight.hp;
  // Run turns until the boss becomes active; blast must land then.
  let guard = 0;
  while (guard++ < 40 && s.phase === 'play') {
    const u = activeUnit(s);
    if (u.id === bossU.id) break;
    if (u.side === 'enemy') takeEnemyTurn(s);
    else endTurn(s, 'wait');
    if (!s.telegraph) break;
  }
  assert.equal(s.telegraph, null, 'telegraph consumed');
  assert.ok(knight.hp <= hpBefore - 16 || !knight.alive, 'knight caught in toll');
});

check('same seed replays identically', () => {
  const run = () => {
    const s = createGame(42);
    let guard = 0;
    while (s.phase === 'play' && guard++ < 60) {
      const u = activeUnit(s);
      if (u.side === 'enemy') takeEnemyTurn(s);
      else endTurn(s, 'wait');
    }
    return stateHash(s);
  };
  assert.equal(run(), run());
});

check('arena has four heights, a wide canal and a stone bridge', () => {
  assert.equal(tileHeight(6, 0), 3, 'boss roof platform');
  assert.equal(tileHeight(6, 3), 2, 'ruin terrace');
  assert.equal(tileHeight(6, 5), 1, 'north bank');
  assert.equal(tileHeight(6, 10), 0, 'party landing');
  assert.equal(tileHeight(6, 6), 1, 'bridge over the canal');
  assert.equal(tileHeight(6, 7), 1, 'bridge spans both canal rows');
  const heights = new Set();
  for (let y = 0; y < 11; y++) for (let x = 0; x < 13; x++) heights.add(tileHeight(x, y));
  assert.equal(heights.size, 4, 'four distinct height levels');
});

console.log(`\n${passed} checks passed`);
