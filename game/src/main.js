// main.js — input, turn flow, popups, and staged screenshot scenes.
// Click a cyan-outlined tile to move, a red foe to attack; A ability, W wait,
// arrows set facing, H help, R restart, M mute.
import {
  createGame, activeUnit, unitAt, moveUnit, applyAttack, applyAbility, endTurn,
  attackTargets, damagePreview, setTelegraph, tileHeight, manhattan,
} from './sim.js';
import { takeEnemyTurn } from './ai.js';
import { render, screenToTile, isoToScreen, W, H } from './render.js';
import { unitScale, spritesReady } from './art.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = parseInt(params.get('seed') || '7', 10) || 7;

let state = createGame(seed);
const view = { t: 0, mode: 'move', cursor: null, popups: [], help: false, forecast: '', still: !!shot };
let buttons = [];
// v4 movement easing: sim moves instantly; the renderer glides the sprite
// between tiles (easeOutCubic + small hop). Shot mode never animates.
const moveAnim = new Map(); // unitId -> {fx, fy, tx, ty, start, dur}
let prevTile = null; // unitId -> {x, y}
function updateMoveAnim(now) {
  view.posOverride = new Map();
  if (shot) { prevTile = null; return; }
  if (!prevTile) {
    prevTile = new Map(state.units.map((u) => [u.id, { x: u.x, y: u.y }]));
    return;
  }
  for (const u of state.units) {
    const prev = prevTile.get(u.id);
    if (prev && u.alive && (prev.x !== u.x || prev.y !== u.y)) {
      const from = isoToScreen(prev.x, prev.y), to = isoToScreen(u.x, u.y);
      const dist = Math.abs(u.x - prev.x) + Math.abs(u.y - prev.y);
      moveAnim.set(u.id, { fx: from.sx, fy: from.sy, tx: to.sx, ty: to.sy, start: now, dur: Math.min(540, 240 + dist * 95) });
    }
    prevTile.set(u.id, { x: u.x, y: u.y });
    const a = moveAnim.get(u.id);
    if (!a) continue;
    const k = Math.min(1, (now - a.start) / a.dur);
    if (k >= 1) { moveAnim.delete(u.id); continue; }
    const e = 1 - Math.pow(1 - k, 3); // easeOutCubic
    view.posOverride.set(u.id, {
      sx: a.fx + (a.tx - a.fx) * e,
      sy: a.fy + (a.ty - a.fy) * e - Math.sin(k * Math.PI) * 9, // hop arc
    });
  }
}
let enemyAt = 0;
let endAt = 0;

function place(unit, x, y, hp, facing) {
  unit.x = x; unit.y = y;
  if (hp != null) unit.hp = hp;
  if (facing) unit.facing = facing;
  unit.alive = unit.hp > 0;
}
function byJob(job, nth = 0) {
  return state.units.filter((u) => u.job === job)[nth];
}
function setOrder(active, rest) {
  state.tick = 240;
  state.activeId = active.id;
  active.nextAt = state.tick;
  active.moved = false;
  active.acted = false;
  rest.forEach((u, i) => { u.nextAt = state.tick + 6 + i * 7; });
  state.turnCount = 17;
}
function popup(x, y, text, label, color = '#ffd9d4', big = true) {
  view.popups.push({ x, y, text, label, color, big, rise: 0, ttl: 999 });
}

// Staged mid-battle scenes for screenshots: real sim state, real labels.
function stageShot(name) {
  const knight = byJob('knight'), archer = byJob('archer'), mage = byJob('mage'), cleric = byJob('cleric');
  const bossU = byJob('boss'), huskA = byJob('husk', 0), huskB = byJob('husk', 1), acolyte = byJob('acolyte');
  if (name === 'battle') {
    // spread across the whole causeway so the wide world reads: backstab
    // pair diagonal on the ruin terrace, Warden on the lavender roof, husk +
    // acolyte on the east shelf, Archer mid-bridge on dry stone (never in
    // the canal), Cleric clear on the front bank away from tree/banner so
    // all 8 units are visible, Mage on the east rise, doom on the east bank
    // v7 denser staging: party pulled toward the centre (Archer at the
    // bridge head in real range of the Husk in the telegraph, Mage on the
    // east rise, Cleric on the front bank), second Husk caught on the west
    // edge tile of the Tolling Doom 3x3 (at the centre its body was buried
    // under the surrounding striped tiles; on the edge it stands clear,
    // same height/facing so the forecast stays SIDE +15%), hover forecast
    // + cursor on that Husk — every label below is computed by
    // damagePreview, nothing is painted on.
    place(knight, 3, 4, 31, 'E'); place(archer, 6, 5, 27, 'N');
    place(mage, 9, 8, 19, 'N'); place(cleric, 5, 9, 29, 'N');
    place(bossU, 7, 1, 132, 'S'); place(huskA, 4, 3, 21, 'N');
    place(huskB, 8, 4, 32, 'S'); place(acolyte, 11, 1, 24, 'S');
    setOrder(archer, [cleric, huskB, knight, mage, acolyte, huskA, bossU]);
    setTelegraph(state, 9, 4);
    const prev = damagePreview(state, knight, huskA, knight.atk);
    popup(huskA.x, huskA.y, '-' + prev.amount, prev.label);
    const shotPrev = damagePreview(state, archer, huskB, archer.atk);
    view.cursor = { x: huskB.x, y: huskB.y };
    view.forecast = `${archer.name} → ${huskB.name}: ~${shotPrev.amount} dmg${shotPrev.label ? ' · ' + shotPrev.label : ''}`;
    state.log = [
      'Bram strikes the Stair Husk from behind: back +30%.',
      'TOLLING DOOM 3×3: striped tiles blast next Warden turn. Move!',
      'Sella\'s turn — cyan outlines move, red foes can be shot.',
    ];
  } else if (name === 'aoe') {
    // Bram caught at the bridge's north end: striped 3x3 covers bridge + canal, the
    // whole party in Mend range on the front bank, Warden on the roof
    place(knight, 6, 5, 16, 'N'); place(archer, 3, 8, 22, 'E');
    place(mage, 9, 8, 25, 'N'); place(cleric, 6, 8, 29, 'N');
    place(bossU, 6, 0, 98, 'S'); place(huskA, 3, 3, 18, 'S');
    place(huskB, 9, 3, 32, 'S'); place(acolyte, 10, 1, 24, 'S');
    setOrder(cleric, [knight, bossU, archer, huskA, mage, acolyte, huskB]);
    setTelegraph(state, 6, 6);
    view.mode = 'ability';
    state.log = [
      'The Warden tolls — red striped tiles blast for 18 next turn.',
      'Bram is caught in the toll zone at 16 HP.',
      'Mira\'s turn — Mend a green ally, then scatter!',
    ];
  } else if (name === 'backstab') {
    // diagonal backstab on the roof edge: Bram a level below and behind-
    // left of the north-facing Warden, bodies a full tile-width apart;
    // he has just struck (acted), so no red target ellipse rings the pair
    place(knight, 6, 2, 38, 'E'); place(archer, 2, 3, 27, 'E');
    place(mage, 3, 8, 25, 'N'); place(cleric, 9, 8, 24, 'N');
    place(bossU, 7, 1, 74, 'N'); place(huskA, 11, 3, 12, 'W');
    place(huskB, 9, 2, 0, 'S'); place(acolyte, 11, 0, 24, 'S');
    setOrder(knight, [archer, bossU, cleric, mage, acolyte, huskA]);
    knight.acted = true;
    knight.moved = true; // already spent his move slipping behind
    const prev = damagePreview(state, knight, bossU, knight.atk);
    popup(bossU.x, bossU.y, '-' + prev.amount, prev.label);
    state.log = [
      'Bram slips behind the Warden on the roof platform.',
      'Back attack: +30% damage. Never show your back.',
      'Bram holds the terrace behind the Warden — back attack +30%.',
    ];
  } else if (name === 'victory') {
    place(knight, 6, 1, 22, 'N'); place(archer, 4, 2, 27, 'E');
    place(mage, 5, 3, 14, 'N'); place(cleric, 8, 2, 29, 'N');
    place(bossU, 7, 1, 0, 'S'); place(huskA, 9, 3, 0, 'S');
    place(huskB, 9, 2, 0, 'S'); place(acolyte, 10, 2, 9, 'S');
    setOrder(knight, [archer, cleric, mage, acolyte]);
    state.phase = 'won';
    state.turnCount = 34;
    state.stats = { damageDealt: 512, healed: 56, partyFallen: 0, aoeHits: 2 };
    state.log = ['The bell is silent. The stair is yours.'];
  }
  state.events = [];
}
if (shot) stageShot(shot);

function drainEvents() {
  for (const ev of state.events) {
    if (ev.type === 'damage') {
      view.popups.push({ x: ev.x, y: ev.y, text: '-' + ev.amount, label: ev.label, color: '#ffd9d4', big: ev.amount >= 14, rise: 0, ttl: 1.6 });
      if (ev.label && ev.label.includes('CRIT')) sfx.crit(); else sfx.hit();
    } else if (ev.type === 'heal') {
      view.popups.push({ x: ev.x, y: ev.y, text: '+' + ev.amount, label: ev.label, color: '#a8ffc9', big: false, rise: 0, ttl: 1.6 });
      sfx.heal();
    } else if (ev.type === 'move') sfx.move();
    else if (ev.type === 'nova' || ev.type === 'explode') { sfx.nova(); if (ev.type === 'explode') sfx.bell(); }
    else if (ev.type === 'telegraph') sfx.telegraph();
    else if (ev.type === 'enrage') sfx.bell();
  }
  state.events = [];
  if (state.phase === 'won') sfx.win();
  if (state.phase === 'lost') sfx.lose();
}

function afterPlayerAction() {
  drainEvents();
  const unit = activeUnit(state);
  view.mode = 'move';
  if (state.phase === 'play' && unit && unit.side === 'party' && unit.moved && unit.acted) {
    endAt = performance.now() + 550;
  }
}

function clickTile(tile) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'party' || state.phase !== 'play' || endAt) return;
  const target = unitAt(state, tile.x, tile.y);
  if (view.mode === 'ability') {
    if (unit.job === 'mage') {
      if (applyAbility(state, unit, tile)) afterPlayerAction();
      return;
    }
    if (target && applyAbility(state, unit, target)) afterPlayerAction();
    return;
  }
  if (target && target.side === 'enemy' && !unit.acted) {
    if (applyAttack(state, unit, target)) afterPlayerAction();
    return;
  }
  if (!unit.moved && moveUnit(state, unit, tile.x, tile.y)) afterPlayerAction();
}

function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (ev.clientX - rect.left) * (W / rect.width),
    py: (ev.clientY - rect.top) * (H / rect.height),
  };
}
function pickUnit(px, py) {
  // Ellipse around each sprite body; the closest centre wins, so a tall unit
  // in front does not steal clicks meant for the tile behind it.
  let best = null, bestScore = 1;
  for (const u of state.units) {
    if (!u.alive) continue;
    const { sx, sy } = isoToScreen(u.x, u.y);
    const s = unitScale(u);
    const dx = (px - sx) / (26 * s);
    const dy = (py - (sy - 40 * s)) / (46 * s);
    const score = dx * dx + dy * dy;
    if (score < bestScore) { bestScore = score; best = u; }
  }
  return best;
}

canvas.addEventListener('pointermove', (ev) => {
  const { px, py } = canvasPos(ev);
  const tile = screenToTile(px, py);
  view.cursor = tile;
  view.forecast = '';
  const unit = activeUnit(state);
  if (unit && unit.side === 'party' && tile) {
    const target = unitAt(state, tile.x, tile.y);
    if (target && target.side === 'enemy') {
      const useAbility = view.mode === 'ability' && unit.job !== 'cleric';
      const targets = attackTargets(state, unit, useAbility);
      if (targets.some((t) => t.id === target.id)) {
        const power = useAbility ? unit.abilityPower : unit.atk;
        const prev = damagePreview(state, unit, target, power);
        view.forecast = `${unit.name} → ${target.name}: ~${prev.amount} dmg${prev.label ? ' · ' + prev.label : ''}`;
      } else {
        view.forecast = `${target.name}: HP ${target.hp}/${target.maxHp} · Lv${tileHeight(target.x, target.y)} · facing ${target.facing}`;
      }
    } else if (target && target.side === 'party') {
      view.forecast = `${target.name} the ${target.title}: HP ${target.hp}/${target.maxHp}`;
    }
  }
});
canvas.addEventListener('pointerdown', (ev) => {
  const { px, py } = canvasPos(ev);
  for (const b of buttons) {
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  if (view.help) { view.help = false; return; }
  const picked = pickUnit(px, py);
  const tile = picked ? { x: picked.x, y: picked.y } : screenToTile(px, py);
  if (tile) { view.cursor = tile; clickTile(tile); }
});

function pressButton(id) {
  const unit = activeUnit(state);
  if (id === 'help') view.help = !view.help;
  else if (id === 'restart') restart();
  else if (id === 'ability' && unit && unit.side === 'party' && !unit.acted) {
    view.mode = view.mode === 'ability' ? 'move' : 'ability';
    sfx.select();
  } else if (id === 'wait' && unit && unit.side === 'party' && state.phase === 'play' && !endAt) {
    const mode = unit.moved && unit.acted ? 'full' : unit.acted ? 'act' : unit.moved ? 'move' : 'wait';
    endTurn(state, mode);
    view.mode = 'move';
    drainEvents();
    enemyAt = performance.now() + 500;
  }
}
function restart() {
  seed += 1;
  state = createGame(seed);
  view.popups = [];
  view.mode = 'move';
  view.help = false;
  endAt = 0;
  enemyAt = 0;
  moveAnim.clear();
  prevTile = null;
}

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  const unit = activeUnit(state);
  if (k === 'h') view.help = !view.help;
  else if (k === 'r') restart();
  else if (k === 'm') setMuted(!isMuted());
  else if (k === 'a') pressButton('ability');
  else if (k === 'w') pressButton('wait');
  else if (k === 'escape') { view.mode = 'move'; view.help = false; }
  else if ((k === 'enter' || k === ' ') && view.cursor) { ev.preventDefault(); clickTile(view.cursor); }
  else if (unit && unit.side === 'party' && state.phase === 'play') {
    const dirs = { arrowup: 'N', arrowdown: 'S', arrowleft: 'W', arrowright: 'E' };
    if (dirs[k]) { unit.facing = dirs[k]; ev.preventDefault(); }
  }
});

function frame(now) {
  view.t = shot ? 1200 : now;
  if (!shot) {
    for (const p of view.popups) { p.rise += 0.55; p.ttl -= 1 / 60; }
    view.popups = view.popups.filter((p) => p.ttl > 0);
    if (endAt && now >= endAt) {
      endAt = 0;
      endTurn(state);
      drainEvents();
      enemyAt = now + 500;
    }
    const unit = activeUnit(state);
    if (state.phase === 'play' && unit && unit.side === 'enemy' && now >= enemyAt) {
      takeEnemyTurn(state);
      drainEvents();
      enemyAt = now + 780;
    }
  }
  updateMoveAnim(now);
  buttons = render(ctx, state, view);
  if (shot && spritesReady()) window.__shotReady = true; // wait for sprite PNGs, not the fallback
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.render_game_to_text = () => JSON.stringify({
  phase: state.phase,
  active: activeUnit(state) ? activeUnit(state).name : null,
  tick: state.tick,
  turnCount: state.turnCount,
  telegraph: state.telegraph ? { cx: state.telegraph.cx, cy: state.telegraph.cy } : null,
  units: state.units.map((u) => ({
    name: u.name, job: u.job, side: u.side, x: u.x, y: u.y,
    height: tileHeight(u.x, u.y), hp: u.hp, alive: u.alive, facing: u.facing,
  })),
  log: state.log.slice(-3),
});
window.advanceTime = () => {};
