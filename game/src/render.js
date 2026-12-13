// render.js — FFT-style diorama, v4 smooth 2.5D polish: scene renders to a
// 1.5x offscreen then downscales with high smoothing; multi-stop gradients
// instead of flat fills, radial soft shadows + AO, additive torch/window
// glow, water specular, fog + tilt-shift edge blur + vignette post pass.
// Thick strata cliffs, grass + stone paving, tower, flooded channel, chibi
// units, slim panels. Screenshot-first (fixed t), labels sim-true.
import { GRID_W, GRID_H } from './data.js';
import { tileHeight, isWater, reachableTiles, attackTargets, activeUnit, timelinePreview, unitById, boss, key } from './sim.js';
import { drawUnit, drawFacingArrow, drawBaseDisc, drawBaseRingFront, unitScale } from './art.js';

export const W = 1280, H = 720;
const CX = 665, CY = 186, TW = 96, TH = 48, HS = 32;
const INK = '#17101f';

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
function panel(ctx, x, y, w, h, fill = 'rgba(22,16,36,0.93)') {
  // soft drop shadow without shadowBlur (very slow in software canvas):
  // two offset translucent rounded rects feather the edge cheaply.
  for (const [dy, a] of [[7, 0.16], [4, 0.22]]) {
    ctx.beginPath(); ctx.roundRect(x, y + dy, w, h, 12);
    ctx.fillStyle = `rgba(5,3,14,${a})`; ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, 'rgba(44,33,66,0.95)'); g.addColorStop(0.5, fill); g.addColorStop(1, 'rgba(15,10,28,0.96)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12);
  ctx.strokeStyle = 'rgba(255,209,102,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 14, y + 1.6); ctx.lineTo(x + w - 14, y + 1.6);
  ctx.strokeStyle = 'rgba(255,240,205,0.28)'; ctx.lineWidth = 1.6; ctx.stroke();
}
function glowDot(ctx, x, y, r, rgba) { // additive radial glow (torch/window/moon)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  const m = rgba.match(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/);
  const [cr, cg, cb, ca] = m ? [+m[1], +m[2], +m[3], +m[4]] : [255, 190, 100, 0.25];
  g.addColorStop(0, `rgba(${cr},${cg},${cb},${ca})`);
  g.addColorStop(0.38, `rgba(${cr},${cg},${cb},${(ca * 0.3).toFixed(3)})`);
  g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function diamond(ctx, sx, sy, w = TW, h = TH) {
  ctx.beginPath();
  ctx.moveTo(sx, sy - h / 2);
  ctx.lineTo(sx + w / 2, sy);
  ctx.lineTo(sx, sy + h / 2);
  ctx.lineTo(sx - w / 2, sy);
  ctx.closePath();
}
function polyGrad(ctx, pts, stops, stroke = false) { // vertical multi-stop fill
  let mnY = 1e9, mxY = -1e9;
  for (const [, y] of pts) { mnY = Math.min(mnY, y); mxY = Math.max(mxY, y); }
  const g = ctx.createLinearGradient(0, mnY, 0, mxY);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  poly(ctx, pts, g, stroke);
}
function poly(ctx, pts, fill, stroke = false) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = 'rgba(23,16,31,0.72)'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke(); }
}

// ---------- backdrop: dusk sky, rain, distant drowned towers, sea ----------
function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#161d3d');
  g.addColorStop(0.3, '#2a3766');
  g.addColorStop(0.52, '#46507e');
  g.addColorStop(0.7, '#6d5480');
  g.addColorStop(0.86, '#96666a');
  g.addColorStop(1, '#2a2438');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // stars up top
  ctx.fillStyle = 'rgba(240,240,255,0.8)';
  for (let i = 0; i < 70; i++) {
    const sx = hash(i, 3, 1) * W, sy = hash(i, 7, 2) * 240;
    ctx.globalAlpha = 0.25 + hash(i, 1, 5) * 0.6;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // moon + halo
  glowDot(ctx, 1085, 118, 105, 'rgba(244,227,187,0.17)');
  ctx.beginPath(); ctx.arc(1085, 118, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#f4e3bb'; ctx.fill();
  ctx.beginPath(); ctx.arc(1072, 110, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#2c3560'; ctx.fill();
  // distant silhouettes, fog-faded toward their bases
  ctx.fillStyle = 'rgba(30,34,64,0.62)';
  const towers = [[185, 330, 40, 300], [238, 270, 30, 360], [1045, 300, 36, 330], [1100, 360, 46, 270]];
  for (const [x, y, w, h] of towers) {
    ctx.fillRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x - 4, y); ctx.lineTo(x + w / 2, y - 32); ctx.lineTo(x + w + 4, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,90,0.75)';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 7 + hash(x, i, 1) * (w - 14), y + 34 + i * 56, 5, 8);
    ctx.fillStyle = 'rgba(30,34,64,0.62)';
  }
  const fogG = ctx.createLinearGradient(0, 300, 0, 640); // aerial perspective
  fogG.addColorStop(0, 'rgba(150,160,205,0)');
  fogG.addColorStop(0.55, 'rgba(150,160,205,0.16)');
  fogG.addColorStop(1, 'rgba(120,130,180,0.05)');
  ctx.fillStyle = fogG; ctx.fillRect(0, 300, W, 340);
  // sea around the island base
  const sg = ctx.createLinearGradient(0, 520, 0, 660);
  sg.addColorStop(0, 'rgba(28,84,96,0.0)');
  sg.addColorStop(0.35, 'rgba(26,90,104,0.85)');
  sg.addColorStop(1, 'rgba(16,52,72,0.95)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 520, W, 140);
  ctx.strokeStyle = 'rgba(190,240,235,0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const wx = 190 + hash(i, 11, 3) * 950;
    const wy = 575 + hash(i, 13, 4) * 70 + Math.sin(t / 700 + i * 2.3) * 2;
    const len = 16 + hash(i, 5, 6) * 34;
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + len / 2, wy - 3, wx + len, wy); ctx.stroke();
  }
  // specular sparkle on the sea (additive, twinkles deterministically)
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const tw = 0.5 + 0.5 * Math.sin(t / 380 + i * 2.9);
    if (tw < 0.35) continue;
    const wx = 200 + hash(i, 17, 3) * 930, wy = 565 + hash(i, 19, 4) * 80;
    ctx.strokeStyle = `rgba(215,250,240,${(0.5 * tw).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + 7 + hash(i, 5, 6) * 13, wy); ctx.stroke();
  }
  ctx.restore();
  // mist bands: soft radial puffs, no hard ellipse edge
  for (let i = 0; i < 5; i++) {
    const mx = ((t / 130 + i * 330) % 1550) - 140, my = 495 + i * 32;
    ctx.save(); ctx.translate(mx, my); ctx.scale(1, 0.16);
    const mg = ctx.createRadialGradient(0, 0, 10, 0, 0, 230);
    mg.addColorStop(0, 'rgba(215,205,240,0.13)'); mg.addColorStop(1, 'rgba(215,205,240,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(0, 0, 230, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ---------- stone tower behind the platform (drawn before tiles) ----------
function brickWall(ctx, x, y, w, h, base, dark) {
  const bg0 = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  bg0.addColorStop(0, base); bg0.addColorStop(0.55, base); bg0.addColorStop(1, dark);
  ctx.fillStyle = bg0;
  ctx.fillRect(x, y, w, h);
  const bh = 15;
  for (let row = 0; row * bh < h; row++) {
    const yy = y + row * bh;
    ctx.fillStyle = row % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(x, yy, w, bh);
    ctx.strokeStyle = 'rgba(30,34,52,0.38)';
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
    const off = (row % 2) * 22;
    for (let bx = x + off; bx < x + w; bx += 44) {
      ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx, Math.min(yy + bh, y + h)); ctx.stroke();
    }
  }
  const vg = ctx.createLinearGradient(x, 0, x + w, 0);
  vg.addColorStop(0, 'rgba(255,240,210,0.14)');
  vg.addColorStop(0.55, 'rgba(0,0,0,0)');
  vg.addColorStop(1, dark);
  ctx.fillStyle = vg;
  ctx.fillRect(x, y, w, h);
  const ao = ctx.createLinearGradient(0, y + h - 46, 0, y + h); // AO at the foot
  ao.addColorStop(0, 'rgba(12,10,26,0)'); ao.addColorStop(1, 'rgba(12,10,26,0.42)');
  ctx.fillStyle = ao; ctx.fillRect(x, y + h - 46, w, 46);
  ctx.strokeStyle = 'rgba(23,16,31,0.72)'; ctx.lineWidth = 1.9;
  ctx.strokeRect(x, y, w, h);
}
function litWindow(ctx, x, y, w, h, t, seed) {
  const flick = 0.85 + 0.15 * Math.sin(t / 240 + seed * 3.1);
  glowDot(ctx, x + w / 2, y + h / 2, w * 2.3, 'rgba(255,176,84,0.20)'); // before path: glow resets it
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + w / 2);
  ctx.quadraticCurveTo(x + w / 2, y - w / 3, x + w, y + w / 2);
  ctx.lineTo(x + w, y + h); ctx.closePath();
  const wg = ctx.createLinearGradient(0, y, 0, y + h);
  wg.addColorStop(0, `rgba(255,${Math.round(226 * flick)},150,0.98)`);
  wg.addColorStop(1, `rgba(255,${Math.round(158 * flick)},70,0.98)`);
  ctx.fillStyle = wg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(23,16,31,0.8)'; ctx.lineWidth = 1.9; ctx.stroke();
  ctx.strokeStyle = 'rgba(90,50,20,0.8)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.42, w * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,248,214,0.75)'; ctx.fill(); // hot core
}
function drawTower(ctx, t) {
  // grass ledge the tower stands on, tucked behind the board's back-left edge
  polyGrad(ctx, [[238, 300], [330, 252], [470, 196], [520, 226], [420, 292], [300, 338]], ['#5c9448', '#4a7a3c', '#33582a']);
  polyGrad(ctx, [[238, 300], [330, 252], [470, 196], [486, 210], [380, 268], [290, 316]], ['#74aa56', '#5c9448', '#47763a']);
  for (let i = 0; i < 40; i++) {
    const gx = 260 + hash(i, 21, 1) * 230, gy = 215 + hash(i, 23, 2) * 95;
    ctx.fillStyle = i % 3 ? 'rgba(140,210,110,0.5)' : 'rgba(40,80,36,0.55)';
    ctx.beginPath(); ctx.ellipse(gx, gy, 5, 2.4, 0, 0, Math.PI * 2); ctx.fill();
  }
  const x = 292, y = 84, w = 152, h = 196;
  // side face (right, in shade)
  poly(ctx, [[x + w, y + 18], [x + w + 34, y + 2], [x + w + 34, y + h - 26], [x + w, y + h]], '#6d7484', true);
  // main face
  brickWall(ctx, x, y, w, h, '#9aa1ae', 'rgba(20,24,44,0.35)');
  // teal shingle lean-to roof on the left
  poly(ctx, [[x - 26, y + 74], [x + 44, y + 34], [x + 44, y + 58], [x - 26, y + 100]], '#2e7d8c', true);
  ctx.strokeStyle = 'rgba(14,50,60,0.7)'; ctx.lineWidth = 2;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x - 26 + i * 4, y + 74 + i * 5.4);
    ctx.lineTo(x + 44, y + 34 + i * 5.4);
    ctx.stroke();
  }
  // battlement cap
  ctx.fillStyle = '#8b93a2';
  for (let i = 0; i < 5; i++) ctx.fillRect(x + 4 + i * 30, y - 14, 18, 16);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
  for (let i = 0; i < 5; i++) ctx.strokeRect(x + 4 + i * 30, y - 14, 18, 16);
  ctx.fillStyle = '#7c8494'; ctx.fillRect(x - 4, y - 2, w + 8, 10);
  ctx.strokeRect(x - 4, y - 2, w + 8, 10);
  // belfry arch with the little bell
  ctx.beginPath();
  ctx.moveTo(x + 52, y + 62); ctx.lineTo(x + 52, y + 30);
  ctx.quadraticCurveTo(x + 76, y + 8, x + 100, y + 30);
  ctx.lineTo(x + 100, y + 62); ctx.closePath();
  ctx.fillStyle = '#232038'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
  poly(ctx, [[x + 64, y + 52], [x + 88, y + 52], [x + 84, y + 30], [x + 76, y + 24], [x + 68, y + 30]], '#c9a86a', true);
  ctx.beginPath(); ctx.arc(x + 76, y + 55, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#8a6a3b'; ctx.fill();
  litWindow(ctx, x + 16, y + 84, 20, 36, t, 1);
  litWindow(ctx, x + 112, y + 84, 20, 36, t, 2);
  // red banner with bell emblem
  const wave = Math.sin(t / 620) * 3;
  poly(ctx, [[x + 58, y + 70], [x + 94, y + 70], [x + 94 + wave, y + 122], [x + 76, y + 110], [x + 58 + wave, y + 122]], '#a83232', true);
  poly(ctx, [[x + 58, y + 70], [x + 76, y + 70], [x + 76, y + 110], [x + 58 + wave, y + 122]], '#c04040', false);
  poly(ctx, [[x + 68, y + 98], [x + 84, y + 98], [x + 81, y + 82], [x + 76, y + 78], [x + 71, y + 82]], '#ffd166', false);
  // arched wooden door (bottom tucked behind the board edge)
  ctx.beginPath();
  ctx.moveTo(x + 52, y + h); ctx.lineTo(x + 52, y + 148);
  ctx.quadraticCurveTo(x + 76, y + 124, x + 100, y + 148);
  ctx.lineTo(x + 100, y + h); ctx.closePath();
  ctx.fillStyle = '#6b4a2f'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.strokeStyle = 'rgba(40,24,12,0.8)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(x + 52 + i * 12, y + 140); ctx.lineTo(x + 52 + i * 12, y + h); ctx.stroke();
  }
  ctx.strokeStyle = '#3c3f4a'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(x + 52, y + 160); ctx.lineTo(x + 100, y + 160); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 52, y + 182); ctx.lineTo(x + 100, y + 182); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 92, y + 171, 4.5, 0, Math.PI * 2);
  ctx.strokeStyle = '#d9b84f'; ctx.lineWidth = 2.6; ctx.stroke();
  // moss at the foot
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = 'rgba(84,140,70,0.65)';
    ctx.beginPath();
    ctx.ellipse(x + 8 + hash(i, 31, 1) * (w - 16), y + h - 6 - hash(i, 33, 2) * 26, 7, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
function drawWatchtower(ctx, t) {
  const x = 952, y = 96, w = 104, h = 168;
  polyGrad(ctx, [[x - 26, y + h + 16], [x + 30, y + h - 22], [x + w + 44, y + h - 52], [x + w + 60, y + h - 18], [x + 40, y + h + 30]], ['#5c9448', '#466f38', '#2e4f26']);
  brickWall(ctx, x, y, w, h, '#8f96a4', 'rgba(20,24,44,0.4)');
  // broken top + teal cap roof
  poly(ctx, [[x - 8, y + 6], [x + w / 2, y - 34], [x + w + 8, y + 6], [x + w - 8, y + 14], [x + 8, y + 14]], '#2e7d8c', true);
  ctx.strokeStyle = 'rgba(14,50,60,0.7)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(x - 8 + i * 12, y + 6 - i * 2); ctx.lineTo(x + w / 2, y - 34 + i * 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w + 8 - i * 12, y + 6 - i * 2); ctx.lineTo(x + w / 2, y - 34 + i * 9); ctx.stroke();
  }
  litWindow(ctx, x + 38, y + 34, 26, 46, t, 3);
  litWindow(ctx, x + 14, y + 102, 18, 32, t, 4);
  // small red banner
  const wave = Math.sin(t / 700 + 2) * 3;
  poly(ctx, [[x + 66, y + 92], [x + 94, y + 92], [x + 94 + wave, y + 134], [x + 80, y + 124], [x + 66 + wave, y + 134]], '#a83232', true);
  poly(ctx, [[x + 74, y + 114], [x + 86, y + 114], [x + 84, y + 102], [x + 80, y + 99], [x + 76, y + 102]], '#ffd166', false);
}

// ---------- terrain ----------
const GRASS = ['#5c9448', '#548a42', '#649c4e', '#4e7f3e'];
const GRASS_L = ['#7cb45e', '#86c068', '#74aa56'];
function isPath(x, y) {
  return (x === 4 && (y === 3 || y === 4 || y === 6 || y === 7)) || (y === 8 && x >= 2 && x <= 6);
}
function drawCliffFace(ctx, sx, sy, side, depth, h, x, y) {
  // side: -1 left face (toward y+1), +1 right face (toward x+1)
  const ex = sx + side * TW / 2;
  const pts = [[ex, sy], [sx, sy + TH / 2], [sx, sy + TH / 2 + depth], [ex, sy + depth]];
  polyGrad(ctx, pts, h === 2
    ? (side < 0 ? ['#98a0b0', '#7e8696', '#565e6e'] : ['#78808f', '#626a7a', '#414857'])
    : (side < 0 ? ['#8a7358', '#6e5c46', '#463a2c'] : ['#6a5540', '#524335', '#33281e']));
  ctx.save();
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath(); ctx.clip();
  // strata bands
  const bandH = 11;
  for (let i = 0; i * bandH < depth + TH / 2; i++) {
    const yy = sy - 4 + i * bandH + hash(x, y, i + (side > 0 ? 40 : 0)) * 3;
    ctx.fillStyle = i % 2
      ? (side < 0 ? 'rgba(255,238,200,0.07)' : 'rgba(255,238,200,0.04)')
      : 'rgba(24,18,30,0.11)';
    ctx.fillRect(Math.min(ex, sx) - 2, yy, TW / 2 + 4, bandH * 0.62);
    ctx.strokeStyle = 'rgba(28,20,26,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(Math.min(ex, sx), yy); ctx.lineTo(Math.max(ex, sx), yy + (side < 0 ? 7 : -7) * 0.4); ctx.stroke();
  }
  if (h === 2) {
    ctx.strokeStyle = 'rgba(34,38,54,0.55)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      const bx = Math.min(ex, sx) + 8 + i * 16 + (hash(x, y, i + 5) * 6);
      ctx.beginPath(); ctx.moveTo(bx, sy + 2); ctx.lineTo(bx, sy + depth + 10); ctx.stroke();
    }
  }
  // rock speckles + cracks
  for (let i = 0; i < 9; i++) {
    const px = Math.min(ex, sx) + hash(x + i, y, i * 3 + (side > 0 ? 9 : 0)) * (TW / 2);
    const py = sy + 4 + hash(y, x + i, i * 5) * Math.max(8, depth);
    ctx.fillStyle = i % 2 ? 'rgba(240,225,195,0.35)' : 'rgba(30,22,28,0.4)';
    ctx.beginPath(); ctx.ellipse(px, py, 3.4, 2, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(26,18,24,0.55)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 2; i++) {
    const cxp = Math.min(ex, sx) + 8 + hash(x, y + i, 77) * (TW / 2 - 16);
    ctx.beginPath();
    ctx.moveTo(cxp, sy + 6);
    ctx.lineTo(cxp + (hash(i, x, y) - 0.5) * 8, sy + depth * 0.55);
    ctx.lineTo(cxp + (hash(y, i, x) - 0.5) * 10, sy + depth + 6);
    ctx.stroke();
  }
  // AO: darkens toward the foot + a soft contact band where faces meet ground
  const bg = ctx.createLinearGradient(0, sy, 0, sy + depth + TH / 2);
  bg.addColorStop(0, 'rgba(0,0,0,0)');
  bg.addColorStop(0.62, 'rgba(10,8,24,0.14)');
  bg.addColorStop(1, 'rgba(10,8,24,0.56)');
  ctx.fillStyle = bg;
  ctx.fillRect(Math.min(ex, sx) - 2, sy - 4, TW / 2 + 4, depth + TH / 2 + 8);
  ctx.restore();
  // grass lip overhanging the edge (only where the drop is real)
  if (depth > 12) {
    const lip = [];
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      lip.push([ex + (sx - ex) * f, sy + (TH / 2) * f + 5 + Math.sin(f * 9 + x * 2 + y) * 2.4]);
    }
    ctx.beginPath();
    ctx.moveTo(ex, sy - 1);
    ctx.lineTo(sx, sy + TH / 2 - 1);
    for (let i = steps; i >= 0; i--) ctx.lineTo(lip[i][0], lip[i][1]);
    ctx.closePath();
    const lg = ctx.createLinearGradient(0, sy - 2, 0, sy + TH / 2 + 9);
    lg.addColorStop(0, h === 2 ? '#74aa56' : '#649c4e'); lg.addColorStop(1, h === 2 ? '#466f38' : '#3c6630');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,40,20,0.45)'; ctx.lineWidth = 1.3; ctx.stroke();
  }
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(22,16,28,0.4)'; ctx.lineWidth = 1.3; ctx.stroke();
  // warm rim along the top edge of the face
  ctx.beginPath(); ctx.moveTo(ex, sy); ctx.lineTo(sx, sy + TH / 2);
  ctx.strokeStyle = 'rgba(255,236,200,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
}
function drawSteps(ctx, sx, sy, side) {
  // stone steps carved into a cliff face (the stair itself)
  for (let i = 0; i < 3; i++) {
    const f = i / 3;
    const cxp = sx + side * (TW / 4) * (1 - f * 0.7);
    const cyp = sy + TH / 4 + i * 10;
    poly(ctx, [[cxp - 17, cyp], [cxp, cyp - 8], [cxp + 17, cyp], [cxp, cyp + 8]], i % 2 ? '#9aa1ae' : '#aab1bd', true);
    poly(ctx, [[cxp - 17, cyp], [cxp, cyp + 8], [cxp, cyp + 13], [cxp - 17, cyp + 5]], '#6d7484');
    poly(ctx, [[cxp + 17, cyp], [cxp, cyp + 8], [cxp, cyp + 13], [cxp + 17, cyp + 5]], '#565e6e');
  }
}
function drawTileTop(ctx, x, y, sx, sy, t) {
  const h = tileHeight(x, y);
  const water = isWater(x, y);
  const bridge = x === 4 && y === 5;
  diamond(ctx, sx, sy);
  { // diagonal multi-stop gradient: lit back corner -> shaded front vertex
    const tg = ctx.createLinearGradient(sx - TW / 2, sy - TH / 2, sx + TW / 2, sy + TH / 2);
    if (water) {
      tg.addColorStop(0, '#3aa3ad'); tg.addColorStop(0.45, '#27808f');
      tg.addColorStop(0.78, '#1c6678'); tg.addColorStop(1, '#144c5e');
    } else if (bridge) {
      tg.addColorStop(0, '#a17342'); tg.addColorStop(0.6, '#8a6238'); tg.addColorStop(1, '#6d4c2a');
    } else if (h === 2) {
      const b = (x + y) % 2;
      tg.addColorStop(0, b ? '#aeb6c2' : '#bcc2cd'); tg.addColorStop(0.55, b ? '#969daa' : '#a3aab6');
      tg.addColorStop(1, b ? '#79818f' : '#848c99');
    } else if (isPath(x, y)) {
      tg.addColorStop(0, '#bfa06e'); tg.addColorStop(0.55, '#a48d5c'); tg.addColorStop(1, '#85704a');
    } else {
      const gi = Math.floor(hash(x, y, 3) * GRASS.length);
      tg.addColorStop(0, GRASS_L[gi % GRASS_L.length]); tg.addColorStop(0.5, GRASS[gi]);
      tg.addColorStop(1, '#3f6e34');
    }
    ctx.fillStyle = tg;
  }
  ctx.fill();
  ctx.save();
  diamond(ctx, sx, sy);
  ctx.clip();
  if (water) {
    ctx.strokeStyle = 'rgba(205,245,240,0.85)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const wy = sy - 11 + i * 11 + Math.sin(t / 520 + x * 1.4 + i * 2.1) * 2;
      ctx.beginPath();
      ctx.moveTo(sx - 30 + i * 7, wy);
      ctx.quadraticCurveTo(sx - 10, wy - 5, sx + 8, wy);
      ctx.quadraticCurveTo(sx + 22, wy + 4, sx + 32 - i * 6, wy);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = 'rgba(230,255,250,0.55)';
      ctx.beginPath();
      ctx.ellipse(sx + (hash(x, y, i + 30) - 0.5) * 70, sy + (hash(y, x, i + 31) - 0.5) * 34, 3, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // specular glints: additive dashes that twinkle with t
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const tw = 0.5 + 0.5 * Math.sin(t / 340 + x * 2.2 + y * 1.3 + i * 2.6);
      if (tw < 0.4) continue;
      const gx = sx + (hash(x, y, i + 34) - 0.5) * 62, gy = sy + (hash(y, x, i + 35) - 0.5) * 30;
      ctx.strokeStyle = `rgba(225,255,248,${(0.75 * tw).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 6 + tw * 8, gy - 1.5); ctx.stroke();
    }
    ctx.restore();
  } else if (bridge) {
    // wooden planks across the channel
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = i % 2 ? '#96693c' : '#7d5730';
      ctx.fillRect(sx - TW / 2, sy + i * 9 - 4, TW, 8);
      ctx.strokeStyle = 'rgba(46,30,16,0.75)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(sx - TW / 2, sy + i * 9 - 4); ctx.lineTo(sx + TW / 2, sy + i * 9 - 4); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(46,30,16,0.5)';
    for (let i = 0; i < 8; i++) {
      const gx = sx + (hash(x, y, i + 50) - 0.5) * 76;
      ctx.beginPath(); ctx.moveTo(gx, sy - 18 + hash(i, x, y) * 8); ctx.lineTo(gx + 6, sy + 14); ctx.stroke();
    }
  } else if (h === 2) {
    // big stone paving slabs: seams parallel to both iso edges + moss
    ctx.strokeStyle = 'rgba(52,58,74,0.65)';
    ctx.lineWidth = 2;
    for (const f of [0]) {
      ctx.beginPath();
      ctx.moveTo(sx + f * TW / 2 - TW / 4, sy + f * TH / 2 + TH / 4);
      ctx.lineTo(sx + f * TW / 2 + TW / 4, sy + f * TH / 2 - TH / 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx + f * TW / 2 - TW / 4, sy - f * TH / 2 - TH / 4);
      ctx.lineTo(sx + f * TW / 2 + TW / 4, sy - f * TH / 2 + TH / 4);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const px = sx + (hash(x, y, i + 60) - 0.5) * 78;
      const py = sy + (hash(y, x, i + 61) - 0.5) * 36;
      ctx.fillStyle = i % 3 ? 'rgba(70,76,92,0.28)' : 'rgba(92,148,72,0.45)';
      ctx.beginPath(); ctx.ellipse(px, py, 3.6, 1.9, 0, 0, Math.PI * 2); ctx.fill();
    }
    // worn highlight
    ctx.fillStyle = 'rgba(255,244,214,0.13)';
    ctx.beginPath(); ctx.ellipse(sx - 12, sy - 6, 26, 11, -0.4, 0, Math.PI * 2); ctx.fill();
  } else {
    // grass: noise speckle, blades, occasional flower / pebble
    for (let i = 0; i < 22; i++) {
      const px = sx + (hash(x, y, i + 70) - 0.5) * 82;
      const py = sy + (hash(y, x, i + 71) - 0.5) * 38;
      ctx.fillStyle = i % 3 ? 'rgba(30,66,28,0.26)' : 'rgba(150,215,110,0.3)';
      ctx.beginPath(); ctx.ellipse(px, py, 5.2, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(34,84,32,0.75)';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const px = sx + (hash(x + 9, y, i + 80) - 0.5) * 74;
      const py = sy + (hash(y, x + 9, i + 81) - 0.5) * 34;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + 1.5, py - 5, px + 3.5, py - 7.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px + 3, py);
      ctx.quadraticCurveTo(px + 3, py - 5, px + 1, py - 7);
      ctx.stroke();
    }
    if (isPath(x, y)) {
      // stepping stones on the dirt path
      for (let i = 0; i < 4; i++) {
        const px = sx + (hash(x, y, i + 90) - 0.5) * 52;
        const py = sy + (hash(y, x, i + 91) - 0.5) * 26;
        ctx.fillStyle = i % 2 ? '#9aa1ae' : '#aab1bd';
        ctx.beginPath(); ctx.ellipse(px, py, 9, 4.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(52,58,74,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    } else if (hash(x, y, 99) > 0.62) {
      const fx = sx + (hash(x, y, 100) - 0.5) * 56, fy = sy + (hash(y, x, 101) - 0.5) * 26;
      ctx.fillStyle = hash(x, y, 102) > 0.5 ? '#f2d67c' : '#e88bb0';
      for (let p = 0; p < 5; p++) {
        ctx.beginPath();
        ctx.ellipse(fx + Math.cos(p * 1.257) * 3.2, fy + Math.sin(p * 1.257) * 2.2, 2.4, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  // soft AO pooled at the front vertex + side corners
  for (const [ax, ay, ar] of [[sx, sy + TH / 2, 30], [sx - TW / 2, sy, 20], [sx + TW / 2, sy, 20]]) {
    const ag = ctx.createRadialGradient(ax, ay, 1, ax, ay, ar);
    ag.addColorStop(0, 'rgba(14,18,16,0.20)'); ag.addColorStop(1, 'rgba(14,18,16,0)');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // bevel: light on back edges, shade on front edges (softer than v3)
  ctx.strokeStyle = 'rgba(255,246,220,0.42)';
  ctx.lineWidth = 1.9;
  ctx.beginPath(); ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy - TH / 2); ctx.lineTo(sx + TW / 2, sy); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,16,28,0.42)';
  ctx.beginPath(); ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy + TH / 2); ctx.lineTo(sx + TW / 2, sy); ctx.stroke();
}
function drawTile(ctx, state, x, y, t, highlights) {
  const h = tileHeight(x, y);
  const { sx, sy } = isoToScreen(x, y);
  const dropL = y + 1 < GRID_H ? h - tileHeight(x, y + 1) : null;
  const dropR = x + 1 < GRID_W ? h - tileHeight(x + 1, y) : null;
  const depthL = dropL === null ? 46 + h * 7 : Math.max(6, dropL * HS + 5);
  const depthR = dropR === null ? 46 + h * 7 : Math.max(6, dropR * HS + 5);
  drawCliffFace(ctx, sx, sy, -1, depthL, h, x, y);
  drawCliffFace(ctx, sx, sy, 1, depthR, h, x, y);
  if (x === 4 && dropL === 1) drawSteps(ctx, sx, sy, -1);
  if (y === 4 && x === 4) { /* bridge approach steps handled by bridge tile */ }
  drawTileTop(ctx, x, y, sx, sy, t);
  const hl = highlights.get(key(x, y));
  if (hl) {
    diamond(ctx, sx, sy, TW - 5, TH - 3);
    ctx.fillStyle = hl.fill;
    ctx.fill();
    ctx.strokeStyle = hl.border;
    ctx.lineWidth = 3;
    ctx.stroke();
    if (hl.stripes) {
      // Tolling Doom hazard stripes: dark maroon bands on saturated orange,
      // nothing like the flat blue move tiles or the solid red attack tiles.
      ctx.save();
      diamond(ctx, sx, sy, TW - 5, TH - 3);
      ctx.clip();
      ctx.strokeStyle = 'rgba(110,0,12,0.92)';
      ctx.lineWidth = 8;
      for (let i = -3; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 18 - 14, sy + 20);
        ctx.lineTo(sx + i * 18 + 14, sy - 20);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,214,64,0.85)';
      ctx.lineWidth = 2.4;
      for (let i = -3; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 18 - 8, sy + 20);
        ctx.lineTo(sx + i * 18 + 20, sy - 20);
        ctx.stroke();
      }
      ctx.restore();
      outlinedText(ctx, '!', sx, sy - 2, 30, '#fff3c4');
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

// ---------- props: trees, torches, banners, rocks ----------
function drawTree(ctx, sx, sy, s, pine) {
  ctx.save(); ctx.translate(sx + 4 * s, sy + 4); ctx.scale(1, 0.34);
  const tg = ctx.createRadialGradient(0, 0, 2, 0, 0, 26 * s);
  tg.addColorStop(0, 'rgba(8,5,16,0.42)'); tg.addColorStop(1, 'rgba(8,5,16,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, 26 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  poly(ctx, [[sx - 4 * s, sy], [sx + 4 * s, sy], [sx + 2.6 * s, sy - 26 * s], [sx - 2.6 * s, sy - 26 * s]], '#5a4632', true);
  if (pine) {
    for (let i = 0; i < 3; i++) {
      const wdt = (30 - i * 7) * s, top = sy - (34 + i * 20) * s, bot = sy - (16 + i * 20) * s;
      poly(ctx, [[sx - wdt, bot], [sx, top], [sx + wdt, bot], [sx + wdt * 0.4, bot - 5 * s], [sx, bot - 1 * s], [sx - wdt * 0.4, bot - 5 * s]], i % 2 ? '#2e6e42' : '#357a4a', true);
      poly(ctx, [[sx - wdt, bot], [sx, top], [sx, bot]], 'rgba(160,230,150,0.28)', false);
    }
  } else {
    const blobs = [[0, -52, 24], [-17, -40, 17], [17, -40, 17], [-8, -62, 16], [10, -60, 15]];
    for (const [bx, by, r] of blobs) { // radial-gradient canopy blobs
      const cg = ctx.createRadialGradient(sx + (bx - r * 0.35) * s, sy + (by - r * 0.42) * s, r * s * 0.15,
        sx + bx * s, sy + by * s, r * s);
      cg.addColorStop(0, '#6faf58'); cg.addColorStop(0.55, '#3f7f3a'); cg.addColorStop(1, '#2a5a2c');
      ctx.beginPath(); ctx.arc(sx + bx * s, sy + by * s, r * s, 0, Math.PI * 2);
      ctx.fillStyle = cg; ctx.fill();
      ctx.strokeStyle = 'rgba(23,16,31,0.34)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.fillStyle = '#e88bb0';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(sx + (hash(i, sx, 1) - 0.5) * 44 * s, sy - (36 + hash(i, sy, 2) * 34) * s, 2.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
function drawTorch(ctx, sx, sy, t, seed) {
  ctx.beginPath(); ctx.ellipse(sx, sy + 2, 13, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,5,16,0.4)'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 40); ctx.stroke();
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 40); ctx.stroke();
  poly(ctx, [[sx - 11, sy - 52], [sx + 11, sy - 52], [sx + 6, sy - 38], [sx - 6, sy - 38]], '#4a3428', true);
  const fl = 1 + Math.sin(t / 125 + seed * 2.7) * 0.16;
  glowDot(ctx, sx, sy - 60, 50, 'rgba(255,150,60,0.24)');
  glowDot(ctx, sx, sy - 60, 21, 'rgba(255,205,110,0.30)');
  ctx.beginPath();
  ctx.moveTo(sx - 8, sy - 52);
  ctx.quadraticCurveTo(sx - 4, sy - 72 * fl, sx + 1, sy - 82 * fl);
  ctx.quadraticCurveTo(sx + 7, sy - 68 * fl, sx + 8, sy - 52);
  const fg = ctx.createLinearGradient(0, sy - 84 * fl, 0, sy - 52);
  fg.addColorStop(0, '#ffc46b'); fg.addColorStop(0.55, '#ff8a3d'); fg.addColorStop(1, '#e85d26');
  ctx.closePath(); ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,16,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx - 4, sy - 52);
  ctx.quadraticCurveTo(sx, sy - 68 * fl, sx + 4, sy - 52);
  ctx.closePath(); ctx.fillStyle = '#ffd166'; ctx.fill();
}
function drawBannerPost(ctx, sx, sy, t, seed) {
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 92); ctx.stroke();
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 92); ctx.stroke();
  ctx.beginPath(); ctx.arc(sx, sy - 95, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#d9b84f'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  const wave = Math.sin(t / 600 + seed) * 4;
  poly(ctx, [[sx, sy - 92], [sx + 40, sy - 88 + wave], [sx + 37, sy - 46 + wave], [sx + 19, sy - 54], [sx, sy - 48]], '#a83232', true);
  poly(ctx, [[sx, sy - 92], [sx + 19, sy - 90 + wave * 0.5], [sx + 19, sy - 54], [sx, sy - 48]], '#c04040', false);
  poly(ctx, [[sx + 13, sy - 64 + wave * 0.5], [sx + 27, sy - 64 + wave * 0.5], [sx + 24, sy - 78 + wave * 0.5], [sx + 20, sy - 81 + wave * 0.5], [sx + 16, sy - 78 + wave * 0.5]], '#ffd166', false);
}
// props pinned to tile corners so they never hide a unit on the tile centre
const PROPS = [
  { x: 0, y: 2, dx: -34, dy: -2, kind: 'torch' },
  { x: 8, y: 2, dx: 34, dy: -2, kind: 'torch' },
  { x: 0, y: 4, dx: -32, dy: 0, kind: 'pine' },
  { x: 8, y: 4, dx: 32, dy: 0, kind: 'round' },
  { x: 1, y: 6, dx: -36, dy: 2, kind: 'round' },
  { x: 7, y: 6, dx: 36, dy: 2, kind: 'pine' },
  { x: 0, y: 7, dx: -30, dy: 4, kind: 'banner' },
  { x: 8, y: 7, dx: 30, dy: 4, kind: 'banner' },
  { x: 3, y: 5, dx: 0, dy: -6, kind: 'torch' },
  { x: 5, y: 5, dx: 0, dy: -6, kind: 'torch' },
];
function drawPropsFor(ctx, s, t) {
  for (const p of PROPS) {
    if (p.x + p.y !== s) continue;
    const { sx, sy } = isoToScreen(p.x, p.y);
    if (p.kind === 'torch') drawTorch(ctx, sx + p.dx, sy + p.dy, t, p.x * 3 + p.y);
    else if (p.kind === 'pine') drawTree(ctx, sx + p.dx, sy + p.dy, 0.92, true);
    else if (p.kind === 'round') drawTree(ctx, sx + p.dx, sy + p.dy, 0.88, false);
    else if (p.kind === 'banner') drawBannerPost(ctx, sx + p.dx, sy + p.dy, t, p.x + p.y);
  }
}
// sprite heights + HP-bar gap; heroes are 1.18x on the board (art.js)
const HEAD_TOP = { boss: 156, mage: 141, knight: 131, husk: 110, archer: 126, acolyte: 112, cleric: 126 };
function hpBar(ctx, unit, sx, sy, w) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(14,10,22,0.92)';
  ctx.beginPath(); ctx.roundRect(sx - w / 2 - 2, sy - 6, w + 4, 12, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(5,3,12,0.95)'; ctx.lineWidth = 1.6; ctx.stroke();
  if (frac > 0) {
    const hg = ctx.createLinearGradient(0, sy - 4, 0, sy + 4);
    if (unit.side === 'party') { hg.addColorStop(0, '#9df2ae'); hg.addColorStop(0.5, '#57d977'); hg.addColorStop(1, '#2f9e4f'); }
    else { hg.addColorStop(0, '#ffb3a3'); hg.addColorStop(0.5, '#ff6b5e'); hg.addColorStop(1, '#d63c30'); }
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 4, w * frac, 8, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.roundRect(sx - w / 2 + 1, sy - 3.4, Math.max(0, w * frac - 2), 2.6, 1.3); ctx.fill();
  }
  text(ctx, String(unit.hp), sx, sy + 1, 10, '#fff', 'center', '900', 'Arial, sans-serif');
}

export function buildHighlights(state, view) {
  const hl = new Map();
  const unit = activeUnit(state);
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
  // Tolling Doom wins over every other highlight: a blast tile must never
  // read as a blue move tile, a green heal tile, or a plain red attack tile.
  if (state.telegraph) {
    for (const tile of state.telegraph.tiles) {
      hl.set(key(tile.x, tile.y), { fill: 'rgba(255,52,8,0.82)', border: '#ffd23d', stripes: true });
    }
  }
  return hl;
}

// Second pass after units: re-stripe the blast zone over feet so the 3x3
// stays unmistakable even where a unit stands in it (upper bodies untouched).
function drawTelegraphOverlay(ctx, state) {
  if (!state.telegraph) return;
  for (const tile of state.telegraph.tiles) {
    const { sx, sy } = isoToScreen(tile.x, tile.y);
    ctx.save();
    diamond(ctx, sx, sy, TW - 5, TH - 3);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,52,8,0.30)';
    ctx.fillRect(sx - TW / 2, sy - TH / 2, TW, TH);
    ctx.strokeStyle = 'rgba(110,0,12,0.55)';
    ctx.lineWidth = 8;
    for (let i = -3; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 18 - 14, sy + 20);
      ctx.lineTo(sx + i * 18 + 14, sy - 20);
      ctx.stroke();
    }
    ctx.restore();
    diamond(ctx, sx, sy, TW - 5, TH - 3);
    ctx.strokeStyle = '#ffd23d';
    ctx.lineWidth = 4;
    ctx.stroke();
    // warning badge at the front vertex, clear of the unit standing centre
    ctx.beginPath();
    ctx.arc(sx, sy + 17, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#c81e08';
    ctx.fill();
    ctx.strokeStyle = '#ffd23d';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    text(ctx, '!', sx, sy + 18, 15, '#fff3c4', 'center', '900', 'Arial, sans-serif');
  }
}

// ---- v4 post pipeline: 1.5x supersampled scene -> downscale -> tilt-shift
// edge blur + fog + vignette; UI/popups stay crisp on top. Deterministic in
// shot mode because view.t is fixed there.
const SS = 1.5;
let sceneCanvas = null, stripCanvas = null, maskCanvas = null;
let staticCanvas = null, staticKey = null; // cached backdrop+towers+tiles+props
function ensureCanvases() {
  if (sceneCanvas) return;
  sceneCanvas = document.createElement('canvas');
  sceneCanvas.width = W * SS; sceneCanvas.height = H * SS;
  stripCanvas = document.createElement('canvas');
  maskCanvas = document.createElement('canvas');
  staticCanvas = document.createElement('canvas');
  staticCanvas.width = W * SS; staticCanvas.height = H * SS;
}
function tiltStrip(ctx, y0, y1, fadeFromTop) {
  // blur by downscale/upscale with smoothing, feathered by a gradient mask
  const h = y1 - y0, f = 4;
  stripCanvas.width = Math.ceil(W / f); stripCanvas.height = Math.ceil(h / f);
  const sc = stripCanvas.getContext('2d');
  sc.imageSmoothingEnabled = true; sc.imageSmoothingQuality = 'high';
  sc.clearRect(0, 0, stripCanvas.width, stripCanvas.height);
  sc.drawImage(ctx.canvas, 0, y0, W, h, 0, 0, stripCanvas.width, stripCanvas.height);
  maskCanvas.width = W; maskCanvas.height = h;
  const mc = maskCanvas.getContext('2d');
  mc.imageSmoothingEnabled = true; mc.imageSmoothingQuality = 'high';
  mc.clearRect(0, 0, W, h);
  mc.drawImage(stripCanvas, 0, 0, W, h);
  mc.globalCompositeOperation = 'destination-in';
  const g = mc.createLinearGradient(0, 0, 0, h);
  if (fadeFromTop) { g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)'); }
  else { g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.88)'); }
  mc.fillStyle = g; mc.fillRect(0, 0, W, h);
  ctx.drawImage(maskCanvas, 0, y0);
}
function postFX(ctx) {
  tiltStrip(ctx, 58, 132, true);   // far edge (tower tops) softens
  tiltStrip(ctx, 556, 652, false); // near edge (cliff foot / sea) softens
  const fog = ctx.createLinearGradient(0, 58, 0, 320); // depth fog, far side
  fog.addColorStop(0, 'rgba(158,170,222,0.20)');
  fog.addColorStop(0.55, 'rgba(158,170,222,0.07)');
  fog.addColorStop(1, 'rgba(158,170,222,0)');
  ctx.fillStyle = fog; ctx.fillRect(0, 58, W, 262);
  glowDot(ctx, 665, 355, 470, 'rgba(255,196,120,0.05)'); // warm centre light
  const vg = ctx.createRadialGradient(640, 355, 330, 640, 355, 830);
  vg.addColorStop(0, 'rgba(10,6,24,0)');
  vg.addColorStop(0.58, 'rgba(10,6,24,0.04)');
  vg.addColorStop(0.84, 'rgba(10,6,24,0.22)');
  vg.addColorStop(1, 'rgba(8,5,20,0.52)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

export function render(ctx, state, view) {
  const t = view.t;
  ensureCanvases();
  const sctx = sceneCanvas.getContext('2d');
  sctx.setTransform(SS, 0, 0, SS, 0, 0);
  sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
  drawScene(sctx, state, view, t);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sceneCanvas, 0, 0, W, H); // supersampled downscale
  postFX(ctx);
  ctx.restore();

  // cursor (crisp, above post)
  if (view.cursor) {
    const { sx, sy } = isoToScreen(view.cursor.x, view.cursor.y);
    diamond(ctx, sx, sy, TW - 2, TH - 1);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // popups (damage numbers, labels) — stacked above the unit's HP bar so
  // the label never sits on the bar; clamped below the top panel for the boss
  for (const p of view.popups) {
    const { sx, sy } = isoToScreen(p.x, p.y);
    const hit = state.units.find((u) => u.alive && u.x === p.x && u.y === p.y);
    const topY = sy - (hit ? (HEAD_TOP[hit.job] ?? 100) : 100);
    const yy = Math.max(90, topY - 48) - p.rise;
    const px = Math.max(215, Math.min(1065, sx + (hit && hit.job === 'boss' ? 96 : 58)));
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.ttl));
    outlinedText(ctx, p.text, px, yy, p.big ? 38 : 27, p.color);
    if (p.label) outlinedText(ctx, p.label, px, yy + 30, 19, '#ffe9a8');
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

function drawScene(ctx, state, view, t) {
  const highlights = buildHighlights(state, view);
  const unit = activeUnit(state);
  // Static layer cache: backdrop/towers/tiles are the expensive part
  // (hundreds of gradients). Rebuild only when highlights change; props
  // (torch flame, banner wave) and units stay dynamic on top.
  const key = [...highlights.entries()].map(([k, v]) => k + v.fill + (v.stripes ? 'S' : '')).join('|');
  if (key !== staticKey) {
    staticKey = key;
    const c = staticCanvas.getContext('2d');
    c.setTransform(SS, 0, 0, SS, 0, 0);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    drawBackdrop(c, t);
    drawTower(c, t);
    drawWatchtower(c, t);
    for (let s = 0; s <= GRID_W + GRID_H - 2; s++) {
      for (let x = 0; x < GRID_W; x++) {
        const y = s - x;
        if (y < 0 || y >= GRID_H) continue;
        drawTile(c, state, x, y, t, highlights);
      }
    }
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(staticCanvas, 0, 0);
  ctx.restore();

  const targetIds = new Set();
  if (unit && unit.side === 'party' && state.phase === 'play' && !unit.acted) {
    for (const tgt of attackTargets(state, unit, view.mode === 'ability')) targetIds.add(tgt.id);
  }
  const posOf = (u) => (view.posOverride && view.posOverride.get(u.id)) || isoToScreen(u.x, u.y);

  // props + units by diagonal over the cached static layer
  for (let s = 0; s <= GRID_W + GRID_H - 2; s++) {
    drawPropsFor(ctx, s, t);
    const here = state.units.filter((u) => u.alive && u.x + u.y === s)
      .sort((a, b) => a.y - b.y);
    for (const u of here) {
      const { sx, sy } = posOf(u);
      const topY = sy - (HEAD_TOP[u.job] ?? 100);
      if (unit && u.id === unit.id && state.phase === 'play') {
        ctx.beginPath();
        ctx.ellipse(sx, sy + 5, 42 * (u.job === 'boss' ? 1.4 : 1), 17 * (u.job === 'boss' ? 1.4 : 1), 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,209,102,0.35)'; ctx.lineWidth = 8; ctx.stroke(); // soft halo
        ctx.beginPath();
        ctx.ellipse(sx, sy + 5, 42 * (u.job === 'boss' ? 1.4 : 1), 17 * (u.job === 'boss' ? 1.4 : 1), 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 3.6;
        ctx.stroke();
        const bounce = Math.abs(Math.sin(t / 320)) * 6;
        ctx.beginPath();
        const ay = topY - 23 - bounce; // clear of the HP bar
        ctx.moveTo(sx - 11, ay); ctx.lineTo(sx + 11, ay); ctx.lineTo(sx, ay + 14);
        ctx.closePath(); ctx.fillStyle = '#ffd166'; ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
      }
      if (targetIds.has(u.id)) {
        ctx.beginPath();
        ctx.ellipse(sx, sy + 5, 44 * (u.job === 'boss' ? 1.3 : 1), 18 * (u.job === 'boss' ? 1.3 : 1), 0, 0, Math.PI * 2);
        ctx.strokeStyle = unit && unit.job === 'cleric' && view.mode === 'ability' ? '#3ddc84' : '#ff4030';
        ctx.lineWidth = 4.2;
        ctx.stroke();
      }
      drawBaseDisc(ctx, u, sx, sy, 1);
      drawFacingArrow(ctx, u, sx, sy, 1);
      drawUnit(ctx, u, sx, sy + 7, 1, t, { ...view, board: true });
      // HP bars are drawn in a final pass below: inside this diagonal loop
      // a bar could be painted over by a front unit, a prop, or the
      // telegraph overlay (the Mage's bar vanished behind striped tiles)
    }
  }

  drawTelegraphOverlay(ctx, state);
  // active/target rings again over the blast stripes so they stay readable
  for (const u of state.units) {
    if (!u.alive || state.phase !== 'play') continue;
    const isActive = unit && u.id === unit.id;
    if (!isActive && !targetIds.has(u.id)) continue;
    const { sx, sy } = posOf(u);
    ctx.beginPath();
    ctx.ellipse(sx, sy + 5, 44 * (u.job === 'boss' ? 1.3 : 1), 18 * (u.job === 'boss' ? 1.3 : 1), 0, 0, Math.PI * 2);
    ctx.strokeStyle = isActive ? '#ffd166'
      : unit && unit.job === 'cleric' && view.mode === 'ability' ? '#3ddc84' : '#ff4030';
    ctx.lineWidth = 4.2;
    ctx.stroke();
  }

  // final marker pass, back to front: team-ring front arc + facing wedge
  // re-stated over the blast stripes, then every HP bar on top of all
  // units/props/overlays so no bar can be occluded in a screenshot
  const markers = state.units.filter((u) => u.alive)
    .sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.y - b.y);
  for (const u of markers) {
    const { sx, sy } = posOf(u);
    drawBaseRingFront(ctx, u, sx, sy, 1);
    drawFacingArrow(ctx, u, sx, sy, 1);
  }
  for (const u of markers) {
    const { sx, sy } = posOf(u);
    // clamp below the top panel: a back-row boss's bar would sit off-screen
    hpBar(ctx, u, sx, Math.max(76, sy - (HEAD_TOP[u.job] ?? 100)), u.job === 'boss' ? 92 : 44);
  }

  // two rain layers (far faint/short, near longer) + drifting dust motes;
  // all positions are hash+t so shot mode (fixed t) is deterministic.
  ctx.lineCap = 'round';
  for (const [n, alpha, len, speed, lw] of [[70, 0.11, 9, 3.4, 1.1], [55, 0.2, 15, 2.4, 1.5]]) {
    ctx.strokeStyle = `rgba(205,225,255,${alpha})`;
    ctx.lineWidth = lw;
    for (let i = 0; i < n; i++) {
      const rx = (hash(i, 41, n) * 1400 + t / 7) % 1400 - 60;
      const ry = (hash(i, 43, n) * 760 + t / speed) % 760 - 20;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + len); ctx.stroke();
    }
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 36; i++) { // warm dust drifting through torch light
    const dx = 230 + ((hash(i, 51, 1) * 900 + t / 90) % 900);
    const dy = 150 + hash(i, 53, 2) * 420 + Math.sin(t / 1100 + i * 1.9) * 7;
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t / 700 + i * 2.4));
    ctx.fillStyle = `rgba(255,222,160,${(0.16 * tw).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(dx, dy, 1.6 + hash(i, 55, 3) * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawTopBar(ctx, state, view, t) {
  panel(ctx, 8, 8, W - 16, 58, 'rgba(20,14,34,0.94)');
  text(ctx, 'STAIR OF THE', 22, 26, 17, '#ffd166');
  text(ctx, 'DROWNED BELL', 22, 47, 17, '#fff3d6');
  text(ctx, 'high ground hits harder', 178, 37, 13.5, '#cbb8e8', 'left', 'italic 600');
  text(ctx, 'TURN ORDER', 665, 17, 11.5, '#cbb8e8', 'center', '900', 'Arial, sans-serif');
  const order = timelinePreview(state, 8);
  const slotW = 56;
  const startX = 665 - (order.length * slotW) / 2;
  order.forEach((id, i) => {
    const u = unitById(state, id);
    const x = startX + i * slotW;
    const active = i === 0;
    ctx.beginPath();
    ctx.roundRect(x + 2, 24, slotW - 4, 38, 8);
    ctx.fillStyle = active ? 'rgba(255,209,102,0.28)' : 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : (u.side === 'party' ? 'rgba(87,217,119,0.6)' : 'rgba(255,107,94,0.6)');
    ctx.lineWidth = active ? 3 : 1.6;
    ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x + 2, 24, slotW - 4, 38, 8); ctx.clip();
    drawUnit(ctx, { ...u, facing: 'S' }, x + slotW / 2, 66, u.job === 'boss' ? 0.25 : 0.36, t, { still: true });
    ctx.restore();
    ctx.fillStyle = 'rgba(16,11,28,0.88)';
    ctx.fillRect(x + 3, 52, slotW - 6, 10);
    text(ctx, u.title.split(' ').pop().toUpperCase(), x + slotW / 2, 57.5, 8, '#fff', 'center', '900', 'Arial, sans-serif');
  });
  const b = boss(state);
  text(ctx, 'BOSS HP', 1186, 24, 11.5, '#ffb3ab', 'center', '900', 'Arial, sans-serif');
  text(ctx, `${Math.max(0, b.hp)} / ${b.maxHp}`, 1186, 46, 21, '#fff', 'center', '900', 'Arial, sans-serif');
}

function button(ctx, buttons, id, x, y, w, h, label, sub, enabled, accent) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = enabled ? (accent || 'rgba(63,127,214,0.9)') : 'rgba(90,84,104,0.55)';
  ctx.fill();
  ctx.strokeStyle = enabled ? '#ffe9a8' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  let size = 16;
  ctx.font = `900 ${size}px Arial, sans-serif`;
  while (ctx.measureText(label).width > w - 12 && size > 10) {
    size -= 1;
    ctx.font = `900 ${size}px Arial, sans-serif`;
  }
  text(ctx, label, x + w / 2, y + h / 2 - (sub ? 9 : 0), size, '#fff', 'center', '900', 'Arial, sans-serif');
  if (sub) text(ctx, sub, x + w / 2, y + h / 2 + 13, 11, 'rgba(255,255,255,0.88)', 'center', '700', 'Arial, sans-serif');
  if (enabled) buttons.push({ id, x, y, w, h });
}

function drawLeftPanel(ctx, state, view, buttons, t) {
  panel(ctx, 8, 74, 150, 570);
  const unit = activeUnit(state);
  const cxp = 83;
  if (unit) {
    text(ctx, unit.side === 'party' ? 'YOUR TURN' : 'ENEMY TURN', cxp, 94, 12.5, unit.side === 'party' ? '#8ff0a8' : '#ffb3ab', 'center', '900', 'Arial, sans-serif');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(16, 106, 134, 104, 10); ctx.clip();
    const g = ctx.createLinearGradient(0, 106, 0, 210);
    g.addColorStop(0, '#3a4470'); g.addColorStop(0.6, '#4a3a5e'); g.addColorStop(1, '#2c5a44');
    ctx.fillStyle = g; ctx.fillRect(16, 106, 134, 104);
    ctx.beginPath(); ctx.ellipse(cxp, 214, 74, 20, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#548a42'; ctx.fill();
    drawUnit(ctx, { ...unit, facing: 'S' }, cxp, 213, unit.job === 'boss' ? 0.62 : 1.04, t, { still: true });
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,209,102,0.4)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(16, 106, 134, 104, 10); ctx.stroke();
    outlinedText(ctx, unit.name.toUpperCase(), cxp, 228, 17, '#fff3d6');
    text(ctx, unit.title, cxp, 249, 14.5, '#ffd166', 'center', 'italic 700');
    text(ctx, `HP ${unit.hp}/${unit.maxHp}  MOVE ${unit.move}`, cxp, 272, 13, '#fff', 'center', '800', 'Arial, sans-serif');
    text(ctx, `ATK ${unit.atk}  RNG ${unit.range}  SPD ${unit.speed}`, cxp, 292, 12, '#cbb8e8', 'center', '700', 'Arial, sans-serif');
    text(ctx, `Height Lv${tileHeight(unit.x, unit.y)} · facing ${unit.facing}`, cxp, 312, 12, '#a8ffc9', 'center', '700', 'Arial, sans-serif');
  }
  const partyTurn = unit && unit.side === 'party' && state.phase === 'play';
  button(ctx, buttons, 'ability', 16, 330, 134, 52,
    unit ? unit.ability.toUpperCase() : 'ABILITY',
    unit ? 'A · ' + (unit.acted ? 'already acted' : unit.abilityCd > 0 ? 'cooling down' : 'click a lit target') : '',
    partyTurn && !unit.acted && unit.abilityCd === 0, view.mode === 'ability' ? 'rgba(139,95,214,0.95)' : 'rgba(95,63,168,0.92)');
  button(ctx, buttons, 'wait', 16, 390, 134, 46, 'WAIT', 'W · return sooner', partyTurn, 'rgba(46,110,84,0.92)');
  text(ctx, 'Blue tile = move', cxp, 452, 12.5, '#bfe0ff', 'center', '700', 'Arial, sans-serif');
  text(ctx, 'Red foe = attack', cxp, 472, 12.5, '#ffb3ab', 'center', '700', 'Arial, sans-serif');
  text(ctx, 'Striped = blast zone', cxp, 492, 12, '#ffb03d', 'center', '900', 'Arial, sans-serif');
  text(ctx, 'Arrows set facing', cxp, 512, 12.5, '#ffe9a8', 'center', '700', 'Arial, sans-serif');
  text(ctx, 'Climb: high ground', cxp, 540, 12, '#a8ffc9', 'center', '700', 'Arial, sans-serif');
  text(ctx, '+15% dmg / level', cxp, 559, 12, '#a8ffc9', 'center', '700', 'Arial, sans-serif');
  button(ctx, buttons, 'help', 16, 588, 64, 38, 'HELP', '', true, 'rgba(70,60,96,0.9)');
  button(ctx, buttons, 'restart', 86, 588, 64, 38, 'RESTART', '', true, 'rgba(70,60,96,0.9)');
}

function drawRightPanel(ctx, state, view, t) {
  panel(ctx, 1122, 74, 150, 570);
  const cxp = 1197;
  text(ctx, 'OBJECTIVE', cxp, 94, 12.5, '#ffd166', 'center', '900', 'Arial, sans-serif');
  text(ctx, 'Silence the', cxp, 117, 15.5, '#fff', 'center');
  text(ctx, 'Bell Warden', cxp, 138, 15.5, '#fff', 'center');
  text(ctx, 'on the top platform', cxp, 159, 12, '#cbb8e8', 'center', 'italic 600');
  if (state.telegraph) {
    ctx.beginPath(); ctx.roundRect(1130, 174, 134, 66, 10);
    ctx.fillStyle = 'rgba(255,60,20,0.45)'; ctx.fill();
    ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, '! TOLLING DOOM', cxp, 193, 13.5, '#ffe9a8', 'center', '900', 'Arial, sans-serif');
    text(ctx, 'striped tiles blast', cxp, 213, 11.5, '#fff', 'center', '700', 'Arial, sans-serif');
    text(ctx, 'next turn — move!', cxp, 228, 11.5, '#fff', 'center', '700', 'Arial, sans-serif');
  }
  text(ctx, 'THE CLIMB', cxp, 266, 12.5, '#ffd166', 'center', '900', 'Arial, sans-serif');
  const rules = [
    'High ground +15%',
    'dmg/level, +1 range',
    'Flank +15% · Back',
    '+30% from behind',
    'Climbing +1 move',
    'Flood: slow, -3 HP',
    'Wait = sooner turn',
  ];
  rules.forEach((r, i) => text(ctx, r, cxp, 288 + i * 20, 12, '#e8ddf5', 'center', '600', 'Arial, sans-serif'));
  text(ctx, 'PARTY', cxp, 448, 12.5, '#8ff0a8', 'center', '900', 'Arial, sans-serif');
  state.units.filter((u) => u.side === 'party').forEach((u, i) => {
    const y = 472 + i * 34;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(1130, y - 15, 134, 30, 7); ctx.clip();
    ctx.fillStyle = u.alive ? 'rgba(255,255,255,0.08)' : 'rgba(255,60,50,0.18)';
    ctx.fillRect(1130, y - 15, 134, 30);
    drawUnit(ctx, { ...u, facing: 'S' }, 1148, y + 17, 0.30, t, { still: true });
    ctx.restore();
    text(ctx, u.title, 1168, y + 1, 12.5, u.alive ? '#fff' : '#ff9a90', 'left', '800', 'Arial, sans-serif');
    text(ctx, u.alive ? `${u.hp}/${u.maxHp}` : 'FALLEN', 1256, y + 1, 12.5, u.alive ? '#a8ffc9' : '#ff9a90', 'right', '800', 'Arial, sans-serif');
  });
  text(ctx, `Turn ${state.turnCount + 1} · seed ${state.seed}`, cxp, 622, 11.5, '#cbb8e8', 'center', '600', 'Arial, sans-serif');
}

function drawBottomBar(ctx, state, view) {
  panel(ctx, 8, 652, W - 16, 60, 'rgba(20,14,34,0.94)');
  const lines = state.log.slice(-2);
  lines.forEach((line, i) => {
    text(ctx, line, 24, 672 + i * 24, 15, i === lines.length - 1 ? '#fff3d6' : '#b9a8d4', 'left', '600', 'Arial, sans-serif');
  });
  if (view.forecast) {
    ctx.beginPath(); ctx.roundRect(760, 660, 300, 42, 10);
    ctx.fillStyle = 'rgba(255,90,40,0.28)'; ctx.fill();
    ctx.strokeStyle = '#ffb03d'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, view.forecast, 910, 681, 15.5, '#ffe9a8', 'center', '900', 'Arial, sans-serif');
  }
  text(ctx, 'HIGH GROUND +15%/LV', 1174, 672, 13.5, '#a8ffc9', 'center', '900', 'Arial, sans-serif');
  text(ctx, 'SIDE +15% · BACK +30%', 1174, 694, 13.5, '#ffd166', 'center', '900', 'Arial, sans-serif');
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
  ctx.fillStyle = 'rgba(12,8,22,0.42)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 410, 205, 460, 305, 'rgba(18,12,30,0.97)');
  const won = state.phase === 'won';
  outlinedText(ctx, won ? 'THE BELL IS SILENT' : 'SWEPT FROM THE STAIR', 640, 258, 33, won ? '#ffd166' : '#ff9a90');
  text(ctx, won ? 'The stair is yours, climbers.' : 'The flood keeps its bell. Climb again.', 640, 298, 17, '#f2e9ff', 'center', 'italic 600');
  const rows = [
    ['Turns taken', state.turnCount],
    ['Damage dealt', state.stats.damageDealt],
    ['Healing done', state.stats.healed],
    ['Climbers fallen', state.stats.partyFallen],
    ['Caught in the toll', state.stats.aoeHits],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 505, 332 + i * 27, 16, '#cbb8e8', 'left', '600', 'Arial, sans-serif');
    text(ctx, String(v), 775, 332 + i * 27, 16, '#fff', 'right', '900', 'Arial, sans-serif');
  });
  // clear of the last stat row (y 440): button sits in its own band
  button(ctx, buttons, 'restart', 540, 462, 200, 38, 'CLIMB AGAIN (R)', '', true, 'rgba(46,110,84,0.95)');
}
