// render.js — screenshot-first canvas: the isometric stair fills the frame,
// timeline ribbon on top, unit card and actions left, objective right.
import { GRID_W, GRID_H } from './data.js';
import { tileHeight, isWater, reachableTiles, attackTargets, activeUnit, timelinePreview, unitById, boss, key } from './sim.js';
import { drawUnit, drawFacingArrow, unitScale } from './art.js';

export const W = 1280, H = 720;
const CX = 640, CY = 178, TW = 96, TH = 48, HS = 25;
const INK = '#191220';

export function isoToScreen(x, y) {
  return { sx: CX + (x - y) * (TW / 2), sy: CY + (x + y) * (TH / 2) - tileHeight(x, y) * HS };
}
export function screenToTile(px, py) {
  let best = null, bestD = 1e9;
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const { sx, sy } = isoToScreen(x, y);
    const d = Math.abs(px - sx) / (TW / 2) + Math.abs(py - sy) / (TH / 2);
    if (d < bestD) { bestD = d; best = { x, y, d }; }
  }
  return bestD <= 1.15 ? best : null;
}

function hash(x, y, i) {
  let n = (x * 374761393 + y * 668265263 + i * 2246822519) >>> 0;
  n = (n ^ (n >> 13)) >>> 0;
  return ((n * 1274126177) >>> 0) / 4294967296;
}
function text(ctx, str, x, y, size, color, align = 'left', weight = '700', font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function outlinedText(ctx, str, x, y, size, color, align = 'center') {
  ctx.font = `900 ${size}px Georgia, serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = INK;
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function panel(ctx, x, y, w, h, fill = 'rgba(24,17,36,0.92)') {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}
function diamond(ctx, sx, sy, w = TW, h = TH) {
  ctx.beginPath();
  ctx.moveTo(sx, sy - h / 2);
  ctx.lineTo(sx + w / 2, sy);
  ctx.lineTo(sx, sy + h / 2);
  ctx.lineTo(sx - w / 2, sy);
  ctx.closePath();
}

function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b2344');
  g.addColorStop(0.45, '#4a3358');
  g.addColorStop(0.75, '#7a4a52');
  g.addColorStop(1, '#2e2438');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // drowned city silhouettes
  ctx.fillStyle = 'rgba(26,19,42,0.85)';
  const towers = [[210, 300, 46, 260], [270, 240, 34, 320], [930, 260, 40, 300], [990, 320, 52, 240], [150, 380, 60, 200], [1060, 390, 58, 190]];
  for (const [x, y, w, h] of towers) {
    ctx.fillRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x - 4, y); ctx.lineTo(x + w / 2, y - 34); ctx.lineTo(x + w + 4, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,90,0.75)';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 8 + hash(x, i, 1) * (w - 16), y + 30 + i * 52, 5, 8);
    ctx.fillStyle = 'rgba(26,19,42,0.85)';
  }
  // the great bell hanging over the platform
  ctx.strokeStyle = 'rgba(20,14,30,0.9)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(560, 58); ctx.lineTo(628, 96); ctx.moveTo(720, 58); ctx.lineTo(652, 96); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(606, 138); ctx.quadraticCurveTo(610, 96, 640, 92); ctx.quadraticCurveTo(670, 96, 674, 138);
  ctx.lineTo(682, 148); ctx.lineTo(598, 148); ctx.closePath();
  ctx.fillStyle = 'rgba(58,42,66,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // moon + drifting mist
  ctx.beginPath(); ctx.arc(1120, 96, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#f4e3bb'; ctx.fill();
  ctx.beginPath(); ctx.arc(1106, 88, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#3a2c50'; ctx.fill();
  ctx.fillStyle = 'rgba(220,205,235,0.10)';
  for (let i = 0; i < 5; i++) {
    const mx = ((t / 90 + i * 290) % 1500) - 120;
    ctx.beginPath(); ctx.ellipse(mx, 540 + i * 26, 190, 20, 0, 0, Math.PI * 2); ctx.fill();
  }
}

const TILE_TOP = ['#54766b', '#8f7c58', '#bfa06e'];
const TILE_TOP2 = ['#62867a', '#a08a62', '#cdb07c'];
const TILE_SIDE = ['#33463f', '#5f5138', '#7d6845'];

function drawTile(ctx, state, x, y, t, highlights) {
  const h = tileHeight(x, y);
  const { sx, sy } = isoToScreen(x, y);
  const depth = 14 + h * HS;
  // cliff sides
  ctx.beginPath();
  ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy + TH / 2); ctx.lineTo(sx, sy + TH / 2 + depth); ctx.lineTo(sx - TW / 2, sy + depth);
  ctx.closePath();
  ctx.fillStyle = TILE_SIDE[h];
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(sx + TW / 2, sy); ctx.lineTo(sx, sy + TH / 2); ctx.lineTo(sx, sy + TH / 2 + depth); ctx.lineTo(sx + TW / 2, sy + depth);
  ctx.closePath();
  ctx.fillStyle = shadeSide(TILE_SIDE[h]);
  ctx.fill();
  // strata lines on the cliff
  ctx.strokeStyle = 'rgba(20,14,26,0.35)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= h + 1; i++) {
    const yy = sy + (depth * i) / (h + 2);
    ctx.beginPath(); ctx.moveTo(sx - TW / 2 + 4, yy - 6); ctx.lineTo(sx, yy + TH / 2 - 8); ctx.lineTo(sx + TW / 2 - 4, yy - 6); ctx.stroke();
  }
  // top
  diamond(ctx, sx, sy);
  const water = isWater(x, y);
  ctx.fillStyle = water ? '#14424f' : ((x + y) % 2 ? TILE_TOP[h] : TILE_TOP2[h]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(22,16,32,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // texture: stone speckles, cracks, moss, foam
  for (let i = 0; i < 6; i++) {
    const px = sx + (hash(x, y, i) - 0.5) * TW * 0.62;
    const py = sy + (hash(y, x, i + 9) - 0.5) * TH * 0.55;
    ctx.fillStyle = water ? 'rgba(190,240,235,0.5)' : (h === 0 ? 'rgba(90,140,90,0.55)' : 'rgba(60,44,28,0.4)');
    ctx.beginPath(); ctx.ellipse(px, py, 3 + hash(x, i, y) * 5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (water) {
    ctx.strokeStyle = 'rgba(205,245,240,0.85)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const wy = sy - 10 + i * 10 + Math.sin(t / 500 + x + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(sx - 26 + i * 6, wy);
      ctx.quadraticCurveTo(sx - 8, wy - 5, sx + 8, wy);
      ctx.quadraticCurveTo(sx + 20, wy + 4, sx + 30 - i * 5, wy);
      ctx.stroke();
    }
  }
  // stair lips where the next tile down begins
  ctx.strokeStyle = 'rgba(255,240,200,0.55)';
  ctx.lineWidth = 3;
  if (y + 1 < GRID_H && tileHeight(x, y + 1) < h) {
    ctx.beginPath(); ctx.moveTo(sx - TW / 4, sy + TH / 4); ctx.lineTo(sx, sy + TH / 2); ctx.stroke();
  }
  if (x + 1 < GRID_W && tileHeight(x + 1, y) < h) {
    ctx.beginPath(); ctx.moveTo(sx + TW / 4, sy + TH / 4); ctx.lineTo(sx, sy + TH / 2); ctx.stroke();
  }
  // highlights
  const hl = highlights.get(key(x, y));
  if (hl) {
    diamond(ctx, sx, sy, TW - 5, TH - 3);
    ctx.fillStyle = hl.fill;
    ctx.fill();
    ctx.strokeStyle = hl.border;
    ctx.lineWidth = 3;
    ctx.stroke();
    if (hl.stripes) {
      ctx.save();
      diamond(ctx, sx, sy, TW - 5, TH - 3);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,240,210,0.9)';
      ctx.lineWidth = 5;
      for (let i = -3; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 18 - 14, sy + 20);
        ctx.lineTo(sx + i * 18 + 14, sy - 20);
        ctx.stroke();
      }
      ctx.restore();
      outlinedText(ctx, '!', sx, sy - 2, 26, '#ffe9a8');
    }
    if (hl.dot) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, 7, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fill();
    }
    if (hl.cross) {
      ctx.strokeStyle = '#ffe1dc';
      ctx.lineWidth = 3;
      const r = 13;
      ctx.beginPath();
      ctx.moveTo(sx - r, sy - r / 2); ctx.lineTo(sx - r / 2, sy - r / 2); ctx.lineTo(sx - r / 2, sy - r);
      ctx.moveTo(sx + r, sy - r / 2); ctx.lineTo(sx + r / 2, sy - r / 2); ctx.lineTo(sx + r / 2, sy - r);
      ctx.moveTo(sx - r, sy + r / 2); ctx.lineTo(sx - r / 2, sy + r / 2); ctx.lineTo(sx - r / 2, sy + r);
      ctx.moveTo(sx + r, sy + r / 2); ctx.lineTo(sx + r / 2, sy + r / 2); ctx.lineTo(sx + r / 2, sy + r);
      ctx.stroke();
    }
  }
}
function shadeSide(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = 0.72;
  return `rgb(${Math.round(((n >> 16) & 255) * f)},${Math.round(((n >> 8) & 255) * f)},${Math.round((n & 255) * f)})`;
}

function drawProp(ctx, kind, sx, sy, t) {
  if (kind === 'brazier') {
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 34); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 16, sy - 34); ctx.lineTo(sx + 16, sy - 34); ctx.lineTo(sx + 9, sy - 22); ctx.lineTo(sx - 9, sy - 22);
    ctx.closePath(); ctx.fillStyle = '#4a3428'; ctx.fill(); ctx.stroke();
    const fl = 1 + Math.sin(t / 130 + sx) * 0.18;
    ctx.beginPath();
    ctx.moveTo(sx - 10, sy - 34);
    ctx.quadraticCurveTo(sx - 4, sy - 58 * fl, sx, sy - 66 * fl);
    ctx.quadraticCurveTo(sx + 6, sy - 54 * fl, sx + 10, sy - 34);
    ctx.closePath(); ctx.fillStyle = '#ff8a3d'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy - 34);
    ctx.quadraticCurveTo(sx, sy - 52 * fl, sx + 5, sy - 34);
    ctx.closePath(); ctx.fillStyle = '#ffd166'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy - 44, 42, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,150,60,0.13)'; ctx.fill();
  } else if (kind === 'banner') {
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 96); ctx.stroke();
    const wave = Math.sin(t / 600 + sx) * 4;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 96);
    ctx.quadraticCurveTo(sx + 26, sy - 92 + wave, sx + 44, sy - 84 + wave);
    ctx.lineTo(sx + 40, sy - 48 + wave);
    ctx.quadraticCurveTo(sx + 20, sy - 56, sx, sy - 52);
    ctx.closePath();
    ctx.fillStyle = '#7a2e4d'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(sx + 20, sy - 72 + wave * 0.6, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166'; ctx.fill();
  } else if (kind === 'pillar') {
    ctx.fillStyle = '#6d5f4c';
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sx - 15, sy); ctx.lineTo(sx - 12, sy - 74); ctx.lineTo(sx + 2, sy - 84); ctx.lineTo(sx + 14, sy - 66); ctx.lineTo(sx + 15, sy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(30,22,36,0.5)';
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(sx - 14, sy - i * 18); ctx.lineTo(sx + 14, sy - i * 18 - 3); ctx.stroke();
    }
  }
}

function hpBar(ctx, unit, sx, sy, w) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(14,10,22,0.85)';
  ctx.beginPath(); ctx.roundRect(sx - w / 2 - 2, sy - 6, w + 4, 12, 5); ctx.fill();
  ctx.fillStyle = unit.side === 'party' ? '#57d977' : '#ff6b5e';
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 4, w * frac, 8, 4); ctx.fill(); }
  text(ctx, String(unit.hp), sx, sy + 1, 10, '#fff', 'center', '900', 'Arial, sans-serif');
}

export function buildHighlights(state, view) {
  const hl = new Map();
  const unit = activeUnit(state);
  if (state.telegraph) {
    for (const tile of state.telegraph.tiles) {
      hl.set(key(tile.x, tile.y), { fill: 'rgba(255,80,30,0.58)', border: '#ff2e1f', stripes: true });
    }
  }
  if (unit && unit.side === 'party' && state.phase === 'play') {
    if (view.mode === 'ability') {
      if (unit.job === 'mage') {
        for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
          if (Math.abs(x - unit.x) + Math.abs(y - unit.y) <= unit.abilityRange) {
            hl.set(key(x, y), { fill: 'rgba(170,90,255,0.42)', border: '#d9a8ff', cross: true });
          }
        }
      } else {
        for (const t of attackTargets(state, unit, true)) {
          hl.set(key(t.x, t.y), unit.job === 'cleric'
            ? { fill: 'rgba(70,220,140,0.5)', border: '#a8ffc9', cross: true }
            : { fill: 'rgba(170,90,255,0.5)', border: '#d9a8ff', cross: true });
        }
      }
    } else {
      if (!unit.moved) {
        for (const tile of reachableTiles(state, unit).values()) {
          if (!hl.has(key(tile.x, tile.y))) {
            hl.set(key(tile.x, tile.y), { fill: 'rgba(30,110,255,0.55)', border: '#ffffff', dot: true });
          }
        }
      }
      if (!unit.acted) {
        for (const t of attackTargets(state, unit, false)) {
          hl.set(key(t.x, t.y), { fill: 'rgba(255,45,35,0.68)', border: '#ffffff', cross: true });
        }
      }
    }
  }
  return hl;
}

export function render(ctx, state, view) {
  const t = view.t;
  drawBackdrop(ctx, t);
  const highlights = buildHighlights(state, view);
  const unit = activeUnit(state);

  // props behind the arena
  drawProp(ctx, 'pillar', 252, 300, t);
  drawProp(ctx, 'pillar', 1036, 310, t);
  drawProp(ctx, 'banner', 300, 330, t);
  drawProp(ctx, 'banner', 958, 340, t);

  const targetIds = new Set();
  if (unit && unit.side === 'party' && state.phase === 'play' && !unit.acted) {
    for (const tgt of attackTargets(state, unit, view.mode === 'ability')) targetIds.add(tgt.id);
  }

  // tiles and units interleaved by diagonal so tall units occlude correctly
  for (let s = 0; s <= GRID_W + GRID_H - 2; s++) {
    for (let x = 0; x < GRID_W; x++) {
      const y = s - x;
      if (y < 0 || y >= GRID_H) continue;
      drawTile(ctx, state, x, y, t, highlights);
    }
    const here = state.units.filter((u) => u.alive && u.x + u.y === s)
      .sort((a, b) => a.y - b.y);
    for (const u of here) {
      const { sx, sy } = isoToScreen(u.x, u.y);
      if (unit && u.id === unit.id && state.phase === 'play') {
        ctx.beginPath();
        ctx.ellipse(sx, sy + 4, 40 * (u.job === 'boss' ? 1.5 : 1), 16 * (u.job === 'boss' ? 1.5 : 1), 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 4;
        ctx.stroke();
        const bounce = Math.abs(Math.sin(t / 280)) * 7;
        ctx.beginPath();
        const ay = sy - 118 * unitScale(u) - bounce;
        ctx.moveTo(sx - 11, ay); ctx.lineTo(sx + 11, ay); ctx.lineTo(sx, ay + 14);
        ctx.closePath(); ctx.fillStyle = '#ffd166'; ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
      }
      if (targetIds.has(u.id)) {
        ctx.beginPath();
        ctx.ellipse(sx, sy + 4, 42 * (u.job === 'boss' ? 1.35 : 1), 17 * (u.job === 'boss' ? 1.35 : 1), 0, 0, Math.PI * 2);
        ctx.strokeStyle = unit && unit.job === 'cleric' && view.mode === 'ability' ? '#3ddc84' : '#ff4030';
        ctx.lineWidth = 4.5;
        ctx.stroke();
      }
      drawFacingArrow(ctx, u, sx, sy, 1);
      drawUnit(ctx, u, sx, sy + 6, 1, t, view);
      hpBar(ctx, u, sx, sy - 104 * unitScale(u), u.job === 'boss' ? 96 : 46);
    }
  }
  drawProp(ctx, 'brazier', 238, 566, t);
  drawProp(ctx, 'brazier', 1050, 576, t);

  // cursor
  if (view.cursor) {
    const { sx, sy } = isoToScreen(view.cursor.x, view.cursor.y);
    diamond(ctx, sx, sy, TW - 2, TH - 1);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // popups (damage numbers, labels)
  for (const p of view.popups) {
    const { sx, sy } = isoToScreen(p.x, p.y);
    const yy = sy - 122 - p.rise;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.ttl));
    outlinedText(ctx, p.text, sx, yy, p.big ? 38 : 27, p.color);
    if (p.label) outlinedText(ctx, p.label, sx, yy + 30, 19, '#ffe9a8');
    ctx.restore();
  }

  const buttons = [];
  drawTopBar(ctx, state, view, t);
  drawLeftPanel(ctx, state, view, buttons, t);
  drawRightPanel(ctx, state, view, t);
  drawBottomBar(ctx, state, view);

  if (view.help) drawHelp(ctx);
  if (state.phase !== 'play') drawEnd(ctx, state, buttons);
  return buttons;
}

function drawTopBar(ctx, state, view, t) {
  panel(ctx, 8, 8, W - 16, 66, 'rgba(20,14,34,0.94)');
  text(ctx, 'STAIR OF THE', 24, 30, 19, '#ffd166');
  text(ctx, 'DROWNED BELL', 24, 52, 19, '#fff3d6');
  text(ctx, 'high ground hits harder', 196, 42, 14, '#cbb8e8', 'left', 'italic 600');
  // timeline ribbon
  text(ctx, 'TURN ORDER', 640, 20, 12, '#cbb8e8', 'center', '900', 'Arial, sans-serif');
  const order = timelinePreview(state, 8);
  const slotW = 58;
  const startX = 640 - (order.length * slotW) / 2;
  order.forEach((id, i) => {
    const u = unitById(state, id);
    const x = startX + i * slotW;
    const active = i === 0;
    ctx.beginPath();
    ctx.roundRect(x + 2, 28, slotW - 4, 42, 8);
    ctx.fillStyle = active ? 'rgba(255,209,102,0.28)' : 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : (u.side === 'party' ? 'rgba(87,217,119,0.6)' : 'rgba(255,107,94,0.6)');
    ctx.lineWidth = active ? 3 : 1.6;
    ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x + 2, 28, slotW - 4, 42, 8); ctx.clip();
    drawUnit(ctx, u, x + slotW / 2, 72, u.job === 'boss' ? 0.3 : 0.46, t, { still: true });
    ctx.restore();
    ctx.fillStyle = 'rgba(16,11,28,0.88)';
    ctx.fillRect(x + 3, 58, slotW - 6, 11);
    text(ctx, u.title.split(' ').pop().toUpperCase(), x + slotW / 2, 64, 8, '#fff', 'center', '900', 'Arial, sans-serif');
  });
  const b = boss(state);
  text(ctx, 'BOSS HP', 1170, 26, 12, '#ffb3ab', 'center', '900', 'Arial, sans-serif');
  text(ctx, `${Math.max(0, b.hp)} / ${b.maxHp}`, 1170, 50, 22, '#fff', 'center', '900', 'Arial, sans-serif');
}

function button(ctx, buttons, id, x, y, w, h, label, sub, enabled, accent) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = enabled ? (accent || 'rgba(63,127,214,0.9)') : 'rgba(90,84,104,0.55)';
  ctx.fill();
  ctx.strokeStyle = enabled ? '#ffe9a8' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 - (sub ? 9 : 0), 17, '#fff', 'center', '900', 'Arial, sans-serif');
  if (sub) text(ctx, sub, x + w / 2, y + h / 2 + 13, 11.5, 'rgba(255,255,255,0.88)', 'center', '700', 'Arial, sans-serif');
  if (enabled) buttons.push({ id, x, y, w, h });
}

function drawLeftPanel(ctx, state, view, buttons, t) {
  panel(ctx, 8, 82, 196, 522);
  const unit = activeUnit(state);
  if (unit) {
    text(ctx, unit.side === 'party' ? 'YOUR TURN' : 'ENEMY TURN', 106, 104, 13, unit.side === 'party' ? '#8ff0a8' : '#ffb3ab', 'center', '900', 'Arial, sans-serif');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(18, 116, 176, 118, 10); ctx.clip();
    const g = ctx.createLinearGradient(0, 116, 0, 234);
    g.addColorStop(0, '#4a3358'); g.addColorStop(1, '#241a38');
    ctx.fillStyle = g; ctx.fillRect(18, 116, 176, 118);
    drawUnit(ctx, unit, 106, 240, unit.job === 'boss' ? 0.62 : 1.05, t, { still: true });
    ctx.restore();
    outlinedText(ctx, unit.name.toUpperCase(), 106, 252, 19, '#fff3d6');
    text(ctx, unit.title, 106, 274, 15, '#ffd166', 'center', 'italic 700');
    text(ctx, `HP ${unit.hp}/${unit.maxHp}   MOVE ${unit.move}`, 106, 298, 14, '#fff', 'center', '800', 'Arial, sans-serif');
    text(ctx, `ATK ${unit.atk}   RANGE ${unit.range}   SPD ${unit.speed}`, 106, 320, 13, '#cbb8e8', 'center', '700', 'Arial, sans-serif');
    text(ctx, `Height Lv${tileHeight(unit.x, unit.y)} · facing ${unit.facing}`, 106, 342, 13, '#a8ffc9', 'center', '700', 'Arial, sans-serif');
  }
  const partyTurn = unit && unit.side === 'party' && state.phase === 'play';
  button(ctx, buttons, 'ability', 18, 362, 176, 54,
    unit ? unit.ability.toUpperCase() : 'ABILITY',
    unit ? 'A · ' + (unit.acted ? 'already acted' : unit.abilityCd > 0 ? 'cooling down' : 'click a lit target') : '',
    partyTurn && !unit.acted && unit.abilityCd === 0, view.mode === 'ability' ? 'rgba(139,95,214,0.95)' : 'rgba(95,63,168,0.92)');
  button(ctx, buttons, 'wait', 18, 426, 176, 48, 'WAIT', 'W · return sooner', partyTurn, 'rgba(46,110,84,0.92)');
  text(ctx, 'Click blue tile = move', 106, 496, 13.5, '#bfe0ff', 'center', '700', 'Arial, sans-serif');
  text(ctx, 'Click red foe = attack', 106, 518, 13.5, '#ffb3ab', 'center', '700', 'Arial, sans-serif');
  text(ctx, 'Arrows set facing', 106, 540, 13.5, '#ffe9a8', 'center', '700', 'Arial, sans-serif');
  button(ctx, buttons, 'help', 18, 556, 84, 38, 'HELP', '', true, 'rgba(70,60,96,0.9)');
  button(ctx, buttons, 'restart', 110, 556, 84, 38, 'RESTART', '', true, 'rgba(70,60,96,0.9)');
}

function drawRightPanel(ctx, state, view, t) {
  panel(ctx, 1076, 82, 196, 522);
  text(ctx, 'OBJECTIVE', 1174, 104, 13, '#ffd166', 'center', '900', 'Arial, sans-serif');
  text(ctx, 'Silence the', 1174, 128, 16, '#fff');
  text(ctx, 'Bell Warden', 1174, 150, 16, '#fff');
  text(ctx, 'on the top platform', 1174, 172, 13, '#cbb8e8', 'center', 'italic 600');
  if (state.telegraph) {
    ctx.beginPath(); ctx.roundRect(1086, 188, 176, 68, 10);
    ctx.fillStyle = 'rgba(255,90,40,0.3)'; ctx.fill();
    ctx.strokeStyle = '#ffb03d'; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, '⚠ TOLLING DOOM', 1174, 208, 15, '#ffe9a8', 'center', '900', 'Arial, sans-serif');
    text(ctx, 'lit tiles blast next', 1174, 230, 12.5, '#fff', 'center', '700', 'Arial, sans-serif');
    text(ctx, 'Warden turn — move!', 1174, 245, 12.5, '#fff', 'center', '700', 'Arial, sans-serif');
  }
  text(ctx, 'THE CLIMB', 1174, 282, 13, '#ffd166', 'center', '900', 'Arial, sans-serif');
  const rules = [
    'High ground: +15% dmg',
    'per level, +1 range',
    'Flank +15% · Back +30%',
    'Climbing costs +1 move',
    'Flood: slow, -3 HP/turn',
    'Wait = sooner next turn',
  ];
  rules.forEach((r, i) => text(ctx, r, 1174, 306 + i * 22, 13, '#e8ddf5', 'center', '600', 'Arial, sans-serif'));
  text(ctx, 'PARTY', 1174, 452, 13, '#8ff0a8', 'center', '900', 'Arial, sans-serif');
  state.units.filter((u) => u.side === 'party').forEach((u, i) => {
    const y = 476 + i * 30;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(1086, y - 13, 176, 27, 7); ctx.clip();
    ctx.fillStyle = u.alive ? 'rgba(255,255,255,0.08)' : 'rgba(255,60,50,0.18)';
    ctx.fillRect(1086, y - 13, 176, 27);
    drawUnit(ctx, u, 1106, y + 16, 0.34, t, { still: true });
    ctx.restore();
    text(ctx, u.title, 1132, y + 1, 13, u.alive ? '#fff' : '#ff9a90', 'left', '800', 'Arial, sans-serif');
    text(ctx, u.alive ? `${u.hp}/${u.maxHp}` : 'FALLEN', 1252, y + 1, 13, u.alive ? '#a8ffc9' : '#ff9a90', 'right', '800', 'Arial, sans-serif');
  });
}

function drawBottomBar(ctx, state, view) {
  panel(ctx, 8, 612, W - 16, 100, 'rgba(20,14,34,0.94)');
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    text(ctx, line, 26, 638 + i * 24, 15.5, i === lines.length - 1 ? '#fff3d6' : '#b9a8d4', 'left', '600', 'Arial, sans-serif');
  });
  if (view.forecast) {
    ctx.beginPath(); ctx.roundRect(700, 626, 340, 44, 10);
    ctx.fillStyle = 'rgba(255,90,40,0.28)'; ctx.fill();
    ctx.strokeStyle = '#ffb03d'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, view.forecast, 870, 648, 16, '#ffe9a8', 'center', '900', 'Arial, sans-serif');
  }
  text(ctx, 'HIGH GROUND +15%/LV', 1174, 640, 14, '#a8ffc9', 'center', '900', 'Arial, sans-serif');
  text(ctx, 'SIDE +15% · BACK +30%', 1174, 664, 14, '#ffd166', 'center', '900', 'Arial, sans-serif');
  text(ctx, `Turn ${state.turnCount + 1} · seed ${state.seed}`, 1174, 688, 12, '#cbb8e8', 'center', '600', 'Arial, sans-serif');
}

function drawHelp(ctx) {
  panel(ctx, 330, 120, 620, 480, 'rgba(18,12,30,0.97)');
  outlinedText(ctx, 'HOW TO CLIMB', 640, 162, 34, '#ffd166');
  const lines = [
    'One stair, three heights, a flooded channel, one bridge.',
    'Your four climbers act in speed order — watch the ribbon.',
    '',
    'CLICK a blue tile to move (climbing and flood cost extra).',
    'CLICK a red foe to attack. A = ability, W = Wait (sooner return).',
    'Arrow keys set facing; the gold arrow under a unit shows it.',
    '',
    'Attacking downhill from high ground: +15% damage per level',
    'and +1 range. Flank +15%, back +30%. Never show your back.',
    '',
    'The Bell Warden telegraphs a 3x3 TOLLING DOOM: striped tiles',
    'blast for 18 on his next turn. Get out, or pay.',
    '',
    'Knight slams and staggers · Archer volleys · Mage novas a 3x3',
    'Cleric mends. Kill the Warden before the bell enrages him.',
    '',
    'H close · R restart · M mute · Enter confirm cursor tile',
  ];
  lines.forEach((l, i) => text(ctx, l, 640, 204 + i * 24, 16.5, '#f2e9ff', 'center', '600', 'Arial, sans-serif'));
}

function drawEnd(ctx, state, buttons) {
  ctx.fillStyle = 'rgba(12,8,22,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 390, 190, 500, 330, 'rgba(18,12,30,0.97)');
  const won = state.phase === 'won';
  outlinedText(ctx, won ? 'THE BELL IS SILENT' : 'SWEPT FROM THE STAIR', 640, 252, 36, won ? '#ffd166' : '#ff9a90');
  text(ctx, won ? 'The stair is yours, climbers.' : 'The flood keeps its bell. Climb again.', 640, 296, 17, '#f2e9ff', 'center', 'italic 600');
  const rows = [
    ['Turns taken', state.turnCount],
    ['Damage dealt', state.stats.damageDealt],
    ['Healing done', state.stats.healed],
    ['Climbers fallen', state.stats.partyFallen],
    ['Caught in the toll', state.stats.aoeHits],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 500, 340 + i * 30, 16, '#cbb8e8', 'left', '600', 'Arial, sans-serif');
    text(ctx, String(v), 780, 340 + i * 30, 16, '#fff', 'right', '900', 'Arial, sans-serif');
  });
  button(ctx, buttons, 'restart', 540, 470, 200, 40, 'CLIMB AGAIN (R)', '', true, 'rgba(46,110,84,0.95)');
}
