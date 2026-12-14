// render.js — FFT-style diorama, v6 wide world: a 13x11 ruined causeway in
// four heights (lavender-slate roof platform, grey ruin terraces, cliff
// shelves, a two-tile flooded canal with a stone bridge, grassy front
// bank). Red Team fixes: move tiles are cyan outlines (never a blue fill
// that merges with the navy canal), every drop carries a dark stone side
// + cast shadow + stair decals so high ground reads in one second, and
// the board is zoomed ~8% (empty sea/sky cropped). v4 smooth
// 2.5D polish kept: 1.5x offscreen downscale, multi-stop gradients, radial
// soft shadows + AO, additive glow, water specular, fog + tilt-shift edge
// blur + vignette. Screenshot-first (fixed t), labels sim-true.
import { GRID_W, GRID_H } from './data.js';
import { tileHeight, isWater, reachableTiles, attackTargets, activeUnit, timelinePreview, unitById, boss, key } from './sim.js';
import { drawUnit, drawFacingArrow, drawBaseDisc, drawBaseRingFront, unitScale } from './art.js';

export const W = 1280, H = 720;
const CX = 590, CY = 150, TW = 80, TH = 40, HS = 27; // +8% zoom vs v6 first cut
const BOARD_SCALE = 0.80; // units small against the wide world, still thumb-readable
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
    const sx = hash(i, 3, 1) * W, sy = hash(i, 7, 2) * 190;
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
  const sg = ctx.createLinearGradient(0, 548, 0, 660);
  sg.addColorStop(0, 'rgba(28,84,96,0.0)');
  sg.addColorStop(0.35, 'rgba(26,90,104,0.85)');
  sg.addColorStop(1, 'rgba(16,52,72,0.95)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 548, W, 112);
  ctx.strokeStyle = 'rgba(190,240,235,0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const wx = 190 + hash(i, 11, 3) * 950;
    const wy = 598 + hash(i, 13, 4) * 52 + Math.sin(t / 700 + i * 2.3) * 2;
    const len = 16 + hash(i, 5, 6) * 34;
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + len / 2, wy - 3, wx + len, wy); ctx.stroke();
  }
  // specular sparkle on the sea (additive, twinkles deterministically)
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const tw = 0.5 + 0.5 * Math.sin(t / 380 + i * 2.9);
    if (tw < 0.35) continue;
    const wx = 200 + hash(i, 17, 3) * 930, wy = 592 + hash(i, 19, 4) * 58;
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
    const off = (row % 2) * 22;
    // per-brick deterministic tone: warm/cool/dark blocks, never flat cartoon
    for (let bx = x - 44 + off; bx < x + w; bx += 44) {
      const hv = hash(Math.round(bx), Math.round(yy), 201);
      ctx.fillStyle = hv > 0.82 ? 'rgba(255,226,180,0.16)'
        : hv > 0.62 ? 'rgba(255,255,255,0.09)'
        : hv > 0.3 ? 'rgba(0,0,0,0.05)' : 'rgba(24,28,52,0.17)';
      ctx.fillRect(Math.max(x, bx), yy, Math.min(44, x + w - Math.max(x, bx)), Math.min(bh, y + h - yy));
      if (hv > 0.55) { // chipped corner highlight on some blocks
        ctx.fillStyle = 'rgba(255,244,214,0.20)';
        ctx.fillRect(Math.max(x, bx) + 2, yy + 1.5, 12 + hv * 14, 2);
      }
    }
    ctx.strokeStyle = 'rgba(26,28,46,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
    for (let bx = x + off; bx < x + w; bx += 44) {
      ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx, Math.min(yy + bh, y + h)); ctx.stroke();
    }
  }
  // stone speckle + hairline cracks + moss creeping from the mortar
  for (let i = 0; i < Math.round(w * h / 260); i++) {
    const px = x + hash(i, Math.round(x), 211) * w, py = y + hash(Math.round(y), i, 212) * h;
    ctx.fillStyle = i % 2 ? 'rgba(255,240,210,0.13)' : 'rgba(20,22,40,0.16)';
    ctx.beginPath(); ctx.ellipse(px, py, 2.6, 1.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(28,30,48,0.5)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    let px = x + (0.15 + hash(i, Math.round(x + y), 213) * 0.7) * w, py = y + hash(i, 7, 214) * h * 0.35;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let j = 0; j < 4; j++) { px += (hash(i, j, 215) - 0.5) * 14; py += 12 + hash(j, i, 216) * 14; ctx.lineTo(px, Math.min(py, y + h - 4)); }
    ctx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const mx = x + hash(i, Math.round(y), 217) * w, my = y + h - hash(Math.round(x), i, 218) * h * 0.55;
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, 15);
    mg.addColorStop(0, 'rgba(92,148,72,0.55)'); mg.addColorStop(1, 'rgba(92,148,72,0)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.ellipse(mx, my, 15, 8, 0, 0, Math.PI * 2); ctx.fill();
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
  polyGrad(ctx, [[168, 316], [258, 266], [398, 208], [448, 240], [348, 306], [228, 354]], ['#5c9448', '#4a7a3c', '#33582a']);
  polyGrad(ctx, [[168, 316], [258, 266], [398, 208], [414, 222], [308, 282], [218, 332]], ['#74aa56', '#5c9448', '#47763a']);
  for (let i = 0; i < 40; i++) {
    const gx = 190 + hash(i, 21, 1) * 230, gy = 228 + hash(i, 23, 2) * 95;
    ctx.fillStyle = i % 3 ? 'rgba(140,210,110,0.5)' : 'rgba(40,80,36,0.55)';
    ctx.beginPath(); ctx.ellipse(gx, gy, 5, 2.4, 0, 0, Math.PI * 2); ctx.fill();
  }
  const x = 216, y = 78, w = 140, h = 204;
  // side face (right, in shade)
  poly(ctx, [[x + w, y + 18], [x + w + 34, y + 2], [x + w + 34, y + h - 26], [x + w, y + h]], '#6d7484', true);
  // main face
  brickWall(ctx, x, y, w, h, '#8d95a5', 'rgba(20,24,44,0.35)');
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
  const x = 958, y = 88, w = 100, h = 176;
  polyGrad(ctx, [[x - 26, y + h + 16], [x + 30, y + h - 22], [x + w + 44, y + h - 52], [x + w + 60, y + h - 18], [x + 40, y + h + 30]], ['#5c9448', '#466f38', '#2e4f26']);
  brickWall(ctx, x, y, w, h, '#848c9c', 'rgba(20,24,44,0.4)');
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
  // the worn spine: landing -> bridge -> north bank -> terrace stair
  return (x === 6 && (y === 4 || y === 5 || y === 8 || y === 9))
    || (y === 10 && x >= 3 && x <= 8);
}
// visual zones (sim only knows height + water): lavender-slate roof on the
// Warden's platform, grey ruin stone west/back, grass banks front.
const isRoof = (x, y) => tileHeight(x, y) === 3 && x >= 4;
const isBridge = (x, y) => x === 6 && (y === 6 || y === 7);
function drawCliffFace(ctx, sx, sy, side, depth, h, x, y) {
  // side: -1 left face (toward y+1), +1 right face (toward x+1)
  const ex = sx + side * TW / 2;
  const pts = [[ex, sy], [sx, sy + TH / 2], [sx, sy + TH / 2 + depth], [ex, sy + depth]];
  polyGrad(ctx, pts, h >= 3
    ? (side < 0 ? ['#a8b0be', '#8b94a4', '#5d6575'] : ['#828b9b', '#6a7282', '#454c5a'])
    : h === 2
      ? (side < 0 ? ['#98a0b0', '#7e8696', '#565e6e'] : ['#78808f', '#626a7a', '#414857'])
      : h === 1
        ? (side < 0 ? ['#94805f', '#77644a', '#4c3e2e'] : ['#75624a', '#5c4c38', '#382c20'])
        : (side < 0 ? ['#7d6c54', '#5f5040', '#3a3026'] : ['#63543f', '#4a3d2f', '#2c241b']));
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
  if (h >= 2) { // ashlar block joints on the ruin walls
    ctx.strokeStyle = 'rgba(34,38,54,0.55)';
    ctx.lineWidth = 1.7;
    for (let i = 0; i < 3; i++) {
      const bx = Math.min(ex, sx) + 6 + i * 13 + (hash(x, y, i + 5) * 5);
      ctx.beginPath(); ctx.moveTo(bx, sy + 2); ctx.lineTo(bx, sy + depth + 10); ctx.stroke();
    }
    // moss + vine streaks creeping down the stone
    for (let i = 0; i < 4; i++) {
      if (hash(x, y, i + 140) < 0.35) continue;
      const vx = Math.min(ex, sx) + 4 + hash(x + i, y, 141) * (TW / 2 - 8);
      ctx.strokeStyle = 'rgba(74,124,58,0.75)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(vx, sy + 3);
      ctx.quadraticCurveTo(vx + 3, sy + depth * 0.45, vx - 2, sy + depth * (0.55 + hash(i, x, y) * 0.4));
      ctx.stroke();
      ctx.fillStyle = 'rgba(110,168,84,0.8)';
      for (let j = 0; j < 3; j++) {
        ctx.beginPath();
        ctx.ellipse(vx + (hash(i, j, x) - 0.5) * 7, sy + 8 + j * depth * 0.22, 3.2, 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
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
    if (h >= 3) { lg.addColorStop(0, '#c3cad4'); lg.addColorStop(1, '#8b94a4'); } // stone cornice
    else if (h === 2) { lg.addColorStop(0, '#6f9c54'); lg.addColorStop(1, '#426636'); } // mossy lip
    else { lg.addColorStop(0, '#649c4e'); lg.addColorStop(1, '#3c6630'); }
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,40,20,0.45)'; ctx.lineWidth = 1.3; ctx.stroke();
  }
  if (depth > 12) { // dark stone side, 13px: the drop reads in one second
    const band = [[ex, sy], [sx, sy + TH / 2], [sx, sy + TH / 2 + 13], [ex, sy + 13]];
    const bgr = ctx.createLinearGradient(0, sy, 0, sy + TH / 2 + 13);
    bgr.addColorStop(0, 'rgba(10,8,22,0.66)');
    bgr.addColorStop(0.72, 'rgba(10,8,22,0.5)');
    bgr.addColorStop(1, 'rgba(10,8,22,0.16)');
    ctx.beginPath();
    band.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath(); ctx.fillStyle = bgr; ctx.fill();
    ctx.beginPath(); ctx.moveTo(ex, sy + 13); ctx.lineTo(sx, sy + TH / 2 + 13);
    ctx.strokeStyle = 'rgba(8,6,18,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(22,16,28,0.4)'; ctx.lineWidth = 1.3; ctx.stroke();
  // warm rim along the top edge of the face
  ctx.beginPath(); ctx.moveTo(ex, sy); ctx.lineTo(sx, sy + TH / 2);
  ctx.strokeStyle = 'rgba(255,240,210,0.6)'; ctx.lineWidth = 2; ctx.stroke();
}
function drawSteps(ctx, sx, sy, side) {
  // pale stone stair decal carved into the cliff face at a real climb
  // point, gold chevrons pointing up-slope so the route reads instantly
  for (let i = 0; i < 3; i++) {
    const f = i / 3;
    const cxp = sx + side * (TW / 4) * (1 - f * 0.7);
    const cyp = sy + TH / 4 + 3 + i * 9;
    poly(ctx, [[cxp - 17, cyp], [cxp, cyp - 8.5], [cxp + 17, cyp], [cxp, cyp + 8.5]], i % 2 ? '#c3cad4' : '#d6dce5', true);
    poly(ctx, [[cxp - 17, cyp], [cxp, cyp + 8.5], [cxp, cyp + 13], [cxp - 17, cyp + 4.5]], '#79818f');
    poly(ctx, [[cxp + 17, cyp], [cxp, cyp + 8.5], [cxp, cyp + 13], [cxp + 17, cyp + 4.5]], '#565e6e');
  }
  const gx = sx + side * TW / 5, gy = sy + TH / 4 - 4;
  ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const dy of [0, 8]) {
    ctx.beginPath();
    ctx.moveTo(gx - 8, gy + dy + 4); ctx.lineTo(gx, gy + dy - 3); ctx.lineTo(gx + 8, gy + dy + 4);
    ctx.stroke();
  }
}
function drawTileTop(ctx, x, y, sx, sy, t) {
  const h = tileHeight(x, y);
  const water = isWater(x, y);
  const bridge = isBridge(x, y);
  const roof = isRoof(x, y);
  const stone = !water && !bridge && !roof && (h >= 2 || (h === 1 && y <= 5 && hash(x, y, 7) > 0.45));
  diamond(ctx, sx, sy);
  { // diagonal multi-stop gradient: lit back corner -> shaded front vertex
    const tg = ctx.createLinearGradient(sx - TW / 2, sy - TH / 2, sx + TW / 2, sy + TH / 2);
    if (water) { // dark navy canal: move outlines / roof must never merge into it
      tg.addColorStop(0, '#26537f'); tg.addColorStop(0.45, '#1a4066');
      tg.addColorStop(0.78, '#122f4f'); tg.addColorStop(1, '#0a213c');
    } else if (bridge) {
      const b2 = (x + y) % 2;
      tg.addColorStop(0, b2 ? '#b4bac4' : '#c2c8d1'); tg.addColorStop(0.55, '#99a1ad'); tg.addColorStop(1, '#767f8d');
    } else if (roof) { // lavender-slate roof: pale violet-grey, never canal navy
      const rp = [['#8388c2', '#666ca8', '#454a80'], ['#8f94ca', '#7176b2', '#4c5188'], ['#7a80b8', '#5d639e', '#3f4478']][Math.floor(hash(x, y, 3) * 3)];
      tg.addColorStop(0, rp[0]); tg.addColorStop(0.55, rp[1]); tg.addColorStop(1, rp[2]);
    } else if (stone) { // grey ruin paving, three weathered palettes
      const sp = [['#aeb6c2', '#969daa', '#79818f'], ['#bcc2cd', '#a3aab6', '#848c99'], ['#b3b0a4', '#9b978a', '#7d7a6e']][Math.floor(hash(x, y, 3) * 3)];
      tg.addColorStop(0, sp[0]); tg.addColorStop(0.55, sp[1]); tg.addColorStop(1, sp[2]);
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
    ctx.strokeStyle = 'rgba(150,205,245,0.38)'; // fine flow lines only
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const wy = sy - 9 + i * 9 + Math.sin(t / 520 + x * 1.4 + i * 2.1) * 1.8;
      ctx.beginPath();
      ctx.moveTo(sx - 24 + i * 6, wy);
      ctx.quadraticCurveTo(sx - 8, wy - 4, sx + 6, wy);
      ctx.quadraticCurveTo(sx + 17, wy + 3.4, sx + 25 - i * 5, wy);
      ctx.stroke();
    }
    // foam where the canal meets a bank or the bridge
    ctx.strokeStyle = 'rgba(220,242,255,0.5)';
    ctx.lineWidth = 2.2;
    if (y === 6) { ctx.beginPath(); ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy - TH / 2); ctx.lineTo(sx + TW / 2, sy); ctx.stroke(); }
    if (y === 7) { ctx.beginPath(); ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy + TH / 2); ctx.lineTo(sx + TW / 2, sy); ctx.stroke(); }
    if (x === 5 || x === 7) { // foam against the bridge piers
      ctx.beginPath();
      if (x === 5) { ctx.moveTo(sx, sy - TH / 2); ctx.lineTo(sx + TW / 2, sy); }
      else { ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy - TH / 2); }
      ctx.stroke();
    }
    if (hash(x, y, 44) > 0.55) { // lily pads
      for (let i = 0; i < 3; i++) {
        const lx = sx + (hash(x, y, i + 45) - 0.5) * 40, ly = sy + (hash(y, x, i + 46) - 0.5) * 20;
        ctx.fillStyle = i % 2 ? '#3f8a4e' : '#4c9a58';
        ctx.beginPath(); ctx.ellipse(lx, ly, 6.5, 3.4, 0.3, 0.5, Math.PI * 1.85); ctx.fill();
        ctx.strokeStyle = 'rgba(20,60,30,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      if (hash(x, y, 47) > 0.6) {
        ctx.fillStyle = '#f2b8d0';
        ctx.beginPath(); ctx.arc(sx + 8, sy - 4, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath(); ctx.arc(sx + 8, sy - 4, 1.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) { // specular glints
      const tw = 0.5 + 0.5 * Math.sin(t / 340 + x * 2.2 + y * 1.3 + i * 2.6);
      if (tw < 0.4) continue;
      const gx = sx + (hash(x, y, i + 34) - 0.5) * 48, gy = sy + (hash(y, x, i + 35) - 0.5) * 24;
      ctx.strokeStyle = `rgba(210,240,255,${(0.42 * tw).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 5 + tw * 7, gy - 1.4); ctx.stroke();
    }
    ctx.restore();
  } else if (bridge) {
    // worn stone slabs + centre seam + moss in the joints
    ctx.strokeStyle = 'rgba(52,58,74,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx - TW / 4, sy + TH / 4); ctx.lineTo(sx + TW / 4, sy - TH / 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - TW / 4, sy - TH / 4); ctx.lineTo(sx + TW / 4, sy + TH / 4); ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const px = sx + (hash(x, y, i + 60) - 0.5) * 58;
      const py = sy + (hash(y, x, i + 61) - 0.5) * 28;
      ctx.fillStyle = i % 3 ? 'rgba(70,76,92,0.3)' : 'rgba(92,148,72,0.5)';
      ctx.beginPath(); ctx.ellipse(px, py, 3.2, 1.7, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,244,214,0.14)';
    ctx.beginPath(); ctx.ellipse(sx - 9, sy - 5, 20, 9, -0.4, 0, Math.PI * 2); ctx.fill();
  } else if (roof) {
    // slate shingle rows parallel to both iso edges + ridge highlight
    ctx.strokeStyle = 'rgba(30,28,72,0.72)';
    ctx.lineWidth = 1.8;
    for (const f of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(sx + f * TW / 2 - TW / 4, sy + f * TH / 2 + TH / 4);
      ctx.lineTo(sx + f * TW / 2 + TW / 4, sy + f * TH / 2 - TH / 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx + f * TW / 2 - TW / 4, sy - f * TH / 2 - TH / 4);
      ctx.lineTo(sx + f * TW / 2 + TW / 4, sy - f * TH / 2 + TH / 4);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(238,238,255,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(sx - TW / 4, sy - TH / 4 + 3); ctx.lineTo(sx + TW / 4, sy + TH / 4 + 3); ctx.stroke();
    for (let i = 0; i < 6; i++) { // moss + slipped slates
      const px = sx + (hash(x, y, i + 62) - 0.5) * 56;
      const py = sy + (hash(y, x, i + 63) - 0.5) * 26;
      ctx.fillStyle = i % 2 ? 'rgba(92,148,72,0.42)' : 'rgba(40,38,92,0.42)';
      ctx.beginPath(); ctx.ellipse(px, py, 3.4, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (stone) {
    // big paving slabs: seams parallel to both iso edges, cracks, moss,
    // and grass creeping in from the corners of the ruin
    ctx.strokeStyle = 'rgba(52,58,74,0.65)';
    ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(sx - TW / 4, sy + TH / 4); ctx.lineTo(sx + TW / 4, sy - TH / 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - TW / 4, sy - TH / 4); ctx.lineTo(sx + TW / 4, sy + TH / 4); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,44,58,0.55)';
    ctx.lineWidth = 1.4;
    const cxp = sx + (hash(x, y, 64) - 0.5) * 30, cyp = sy + (hash(y, x, 65) - 0.5) * 16;
    ctx.beginPath(); ctx.moveTo(cxp - 12, cyp + 5); ctx.lineTo(cxp - 2, cyp); ctx.lineTo(cxp + 7, cyp + 4); ctx.lineTo(cxp + 14, cyp - 2); ctx.stroke();
    for (let i = 0; i < 11; i++) {
      const px = sx + (hash(x, y, i + 60) - 0.5) * 60;
      const py = sy + (hash(y, x, i + 61) - 0.5) * 28;
      ctx.fillStyle = i % 3 ? 'rgba(70,76,92,0.28)' : 'rgba(92,148,72,0.48)';
      ctx.beginPath(); ctx.ellipse(px, py, 3.4, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (hash(x, y, 66) > 0.4) { // grass patch swallowing a corner
      const gx = sx + (hash(x, y, 67) > 0.5 ? 20 : -20), gy = sy + (hash(y, x, 68) - 0.5) * 14;
      const gg = ctx.createRadialGradient(gx, gy, 2, gx, gy, 17);
      gg.addColorStop(0, 'rgba(92,148,72,0.85)'); gg.addColorStop(1, 'rgba(92,148,72,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.ellipse(gx, gy, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,244,214,0.13)';
    ctx.beginPath(); ctx.ellipse(sx - 10, sy - 5, 21, 9, -0.4, 0, Math.PI * 2); ctx.fill();
  } else {
    // grass: noise speckle, wild tufts, puddles, flowers, pebbles
    for (let i = 0; i < 20; i++) {
      const px = sx + (hash(x, y, i + 70) - 0.5) * 62;
      const py = sy + (hash(y, x, i + 71) - 0.5) * 30;
      ctx.fillStyle = i % 3 ? 'rgba(30,66,28,0.26)' : 'rgba(150,215,110,0.3)';
      ctx.beginPath(); ctx.ellipse(px, py, 4.6, 2.3, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(34,84,32,0.8)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) { // wild grass tufts, taller than v5
      const px = sx + (hash(x + 9, y, i + 80) - 0.5) * 56;
      const py = sy + (hash(y, x + 9, i + 81) - 0.5) * 26;
      const th = 7 + hash(i, x, y) * 5;
      for (const lean of [-2.6, 0.4, 3]) {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + lean * 0.5, py - th * 0.6, px + lean, py - th);
        ctx.stroke();
      }
    }
    if (isPath(x, y)) {
      for (let i = 0; i < 4; i++) { // stepping stones on the dirt path
        const px = sx + (hash(x, y, i + 90) - 0.5) * 42;
        const py = sy + (hash(y, x, i + 91) - 0.5) * 20;
        ctx.fillStyle = i % 2 ? '#9aa1ae' : '#aab1bd';
        ctx.beginPath(); ctx.ellipse(px, py, 8, 4.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(52,58,74,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
      }
    } else if (hash(x, y, 103) > 0.72 && h === 0) { // rain puddle
      const px = sx + (hash(x, y, 104) - 0.5) * 34, py = sy + (hash(y, x, 105) - 0.5) * 16;
      const pg = ctx.createRadialGradient(px - 4, py - 2, 1, px, py, 15);
      pg.addColorStop(0, 'rgba(170,220,245,0.9)'); pg.addColorStop(0.6, 'rgba(90,150,200,0.75)'); pg.addColorStop(1, 'rgba(70,120,175,0.25)');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.ellipse(px, py, 15, 6.5, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(230,250,255,0.7)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(px - 3, py - 1.5, 7, 2.6, -0.15, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();
    } else if (hash(x, y, 99) > 0.55) { // wildflowers
      for (let f = 0; f < 3; f++) {
        const fx = sx + (hash(x, y, 100 + f) - 0.5) * 46, fy = sy + (hash(y, x, 110 + f) - 0.5) * 22;
        ctx.fillStyle = ['#f2d67c', '#e88bb0', '#f5f0dc'][f % 3];
        for (let p2 = 0; p2 < 5; p2++) {
          ctx.beginPath();
          ctx.ellipse(fx + Math.cos(p2 * 1.257) * 2.8, fy + Math.sin(p2 * 1.257) * 1.9, 2.1, 1.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (!water) { // per-tile deterministic wear: warm/cool tint blotch so no
    // two tiles of a zone repeat, plus a second crack on some stone/roof
    const hv = hash(x, y, 231);
    const bx = sx + (hash(x, y, 232) - 0.5) * 34, by = sy + (hash(y, x, 233) - 0.5) * 16;
    const bg2 = ctx.createRadialGradient(bx, by, 2, bx, by, 26);
    bg2.addColorStop(0, hv > 0.55 ? 'rgba(255,230,180,0.18)' : 'rgba(30,40,80,0.19)');
    bg2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg2;
    ctx.beginPath(); ctx.ellipse(bx, by, 26, 13, -0.4, 0, Math.PI * 2); ctx.fill();
    if ((stone || roof || bridge) && hv > 0.45) {
      ctx.strokeStyle = 'rgba(38,42,58,0.5)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      const cx2 = sx + (hash(x, y, 234) - 0.5) * 36, cy2 = sy + (hash(y, x, 235) - 0.5) * 18;
      ctx.beginPath(); ctx.moveTo(cx2 - 10, cy2 - 3);
      ctx.lineTo(cx2 - 2, cy2 + 2); ctx.lineTo(cx2 + 5, cy2 - 2); ctx.lineTo(cx2 + 11, cy2 + 3); ctx.stroke();
      for (let i = 0; i < 4; i++) { // grit pebbles
        ctx.fillStyle = i % 2 ? 'rgba(60,66,84,0.4)' : 'rgba(240,238,230,0.35)';
        ctx.beginPath();
        ctx.ellipse(sx + (hash(x, y, i + 236) - 0.5) * 52, sy + (hash(y, x, i + 240) - 0.5) * 24, 2.2, 1.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (!stone && !roof && hv > 0.68) { // dry worn patch on grass
      ctx.fillStyle = 'rgba(196,170,110,0.28)';
      ctx.beginPath(); ctx.ellipse(bx, by, 13, 6, -0.3, 0, Math.PI * 2); ctx.fill();
    }
  }
  // soft AO pooled at the front vertex + side corners
  for (const [ax, ay, ar] of [[sx, sy + TH / 2, 24], [sx - TW / 2, sy, 16], [sx + TW / 2, sy, 16]]) {
    const ag = ctx.createRadialGradient(ax, ay, 1, ax, ay, ar);
    ag.addColorStop(0, 'rgba(14,18,16,0.20)'); ag.addColorStop(1, 'rgba(14,18,16,0)');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // bevel: light on back edges, shade on front edges
  ctx.strokeStyle = 'rgba(255,246,220,0.42)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy - TH / 2); ctx.lineTo(sx + TW / 2, sy); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,16,28,0.42)';
  ctx.beginPath(); ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy + TH / 2); ctx.lineTo(sx + TW / 2, sy); ctx.stroke();
}
// only tiles whose front neighbour is exactly one level lower (verified)
const STAIRS_L = new Set(['4,2', '8,2', '2,3', '6,3', '11,5', '6,7', '3,9', '10,9']);
const STAIRS_R = new Set(['8,0', '5,2', '10,1', '4,4', '9,4', '10,8']);
function drawBridgeParapets(ctx, sx, sy, y) {
  // low stone rails along both long edges of the bridge span, broken
  // where the span meets the banks so units read as walking through
  for (const side of [-1, 1]) {
    const ex = sx + side * TW / 2; // side vertex
    const bx = sx + side * TW / 4, by = sy - TH / 4; // back-edge midpoint
    const fx = sx + side * TW / 4, fy = sy + TH / 4; // front-edge midpoint
    const lift = 13;
    // back rail (behind a unit on the bridge) and front rail (in front)
    poly(ctx, [[bx, by], [ex, sy], [ex, sy - lift], [bx, by - lift]], side < 0 ? '#8b94a4' : '#79818f', true);
    poly(ctx, [[bx, by - lift], [ex, sy - lift], [ex - side * 3, sy - lift - 4], [bx - side * 3, by - lift - 4]], '#c2c8d1', true);
    poly(ctx, [[ex, sy], [fx, fy], [fx, fy - lift], [ex, sy - lift]], side < 0 ? '#79818f' : '#6a7282', true);
    poly(ctx, [[ex, sy - lift], [fx, fy - lift], [fx - side * 3, fy - lift - 4], [ex - side * 3, sy - lift - 4]], '#aeb6c2', true);
    // moss + a missing chunk on the front rail
    ctx.fillStyle = 'rgba(92,148,72,0.65)';
    ctx.beginPath(); ctx.ellipse((ex + fx) / 2, (sy + fy) / 2 - lift - 2, 7, 3, side * 0.45, 0, Math.PI * 2); ctx.fill();
  }
  // pier footings dropping into the canal at the span ends
  if (y === 7) {
    poly(ctx, [[sx - 12, sy + TH / 2 - 2], [sx + 12, sy + TH / 2 - 2], [sx + 9, sy + TH / 2 + 16], [sx - 9, sy + TH / 2 + 16]], '#5d6575', true);
  }
}
function drawTile(ctx, state, x, y, t) {
  const h = tileHeight(x, y);
  const { sx, sy } = isoToScreen(x, y);
  const dropL = y + 1 < GRID_H ? h - tileHeight(x, y + 1) : null;
  const dropR = x + 1 < GRID_W ? h - tileHeight(x + 1, y) : null;
  const depthL = dropL === null ? 38 + h * 6 : Math.max(5, dropL * HS + 4);
  const depthR = dropR === null ? 38 + h * 6 : Math.max(5, dropR * HS + 4);
  drawCliffFace(ctx, sx, sy, -1, depthL, h, x, y);
  drawCliffFace(ctx, sx, sy, 1, depthR, h, x, y);
  // carved stair flights at the real climb points (several, both faces)
  if (STAIRS_L.has(key(x, y)) && dropL === 1) drawSteps(ctx, sx, sy, -1);
  if (STAIRS_R.has(key(x, y)) && dropR === 1) drawSteps(ctx, sx, sy, 1);
  drawTileTop(ctx, x, y, sx, sy, t);
  if (isBridge(x, y)) drawBridgeParapets(ctx, sx, sy, y);
}
function drawHighlight(ctx, x, y, hl) {
  const { sx, sy } = isoToScreen(x, y);
  if (hl) {
    diamond(ctx, sx, sy, TW - 5, TH - 3);
    ctx.fillStyle = hl.fill;
    ctx.fill();
    ctx.strokeStyle = hl.border;
    ctx.lineWidth = hl.dot ? 3.8 : 3;
    ctx.stroke();
    if (hl.dot) { // dark under-stroke so cyan pops on grass, stone and navy alike
      diamond(ctx, sx, sy, TW - 1, TH - 1);
      ctx.strokeStyle = 'rgba(6,24,38,0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    if (hl.stripes) {
      // Tolling Doom hazard stripes: dark maroon bands on saturated orange,
      // nothing like the cyan move outlines or the solid red attack tiles.
      ctx.save();
      diamond(ctx, sx, sy, TW - 5, TH - 3);
      ctx.clip();
      ctx.strokeStyle = 'rgba(110,0,12,0.92)';
      ctx.lineWidth = 7;
      for (let i = -3; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 14 - 11, sy + 16);
        ctx.lineTo(sx + i * 14 + 11, sy - 16);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,214,64,0.85)';
      ctx.lineWidth = 2.2;
      for (let i = -3; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 14 - 6, sy + 16);
        ctx.lineTo(sx + i * 14 + 16, sy - 16);
        ctx.stroke();
      }
      ctx.restore();
      outlinedText(ctx, '!', sx, sy - 2, 24, '#fff3c4');
    }
    if (hl.dot) { // cyan centre pip: the move marker, no filled tile
      ctx.beginPath();
      ctx.ellipse(sx, sy, 7.5, 4.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#3ee6ff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,30,44,0.9)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(sx, sy, 2.6, 1.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#eaffff';
      ctx.fill();
    }
    if (hl.cross) {
      ctx.strokeStyle = '#ffe1dc';
      ctx.lineWidth = 3;
      const r = 11;
      ctx.beginPath();
      ctx.moveTo(sx - r, sy - r / 2); ctx.lineTo(sx - r / 2, sy - r / 2); ctx.lineTo(sx - r / 2, sy - r);
      ctx.moveTo(sx + r, sy - r / 2); ctx.lineTo(sx + r / 2, sy - r / 2); ctx.lineTo(sx + r / 2, sy - r);
      ctx.moveTo(sx - r, sy + r / 2); ctx.lineTo(sx - r / 2, sy + r / 2); ctx.lineTo(sx - r / 2, sy + r);
      ctx.moveTo(sx + r, sy + r / 2); ctx.lineTo(sx + r / 2, sy + r / 2); ctx.lineTo(sx + r / 2, sy + r);
      ctx.stroke();
    }
  }
}

// Cast shadow each raised tile throws onto the lower tile in front of it:
// a dark strip hugging the shared edge, drawn after all tile tops (so the
// lower tile cannot paint over it) and before highlights/units.
function drawHeightShadows(ctx) {
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const h = tileHeight(x, y);
    const { sx, sy } = isoToScreen(x, y);
    const strip = (ax, ay, bx, by, cx, cy, drop) => {
      const a2 = [ax + (cx - ax) * 0.5, ay + (cy - ay) * 0.5];
      const b2 = [bx + (cx - bx) * 0.5, by + (cy - by) * 0.5];
      const g = ctx.createLinearGradient((ax + bx) / 2, (ay + by) / 2, (a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2);
      g.addColorStop(0, `rgba(5,4,16,${drop >= 2 ? 0.52 : 0.4})`);
      g.addColorStop(1, 'rgba(5,4,16,0)');
      poly(ctx, [[ax, ay], [bx, by], b2, a2], g);
    };
    if (y + 1 < GRID_H && h > tileHeight(x, y + 1)) {
      const drop = h - tileHeight(x, y + 1), dy = drop * HS;
      strip(sx - TW / 2, sy + dy, sx, sy + TH / 2 + dy, sx - TW / 2, sy + TH / 2 + dy, drop);
    }
    if (x + 1 < GRID_W && h > tileHeight(x + 1, y)) {
      const drop = h - tileHeight(x + 1, y), dy = drop * HS;
      strip(sx, sy + TH / 2 + dy, sx + TW / 2, sy + dy, sx + TW / 2, sy + TH / 2 + dy, drop);
    }
  }
}

// ---------- props: trees, torches, banners, rocks ----------
function drawTree(ctx, sx, sy, s, pine) {
  ctx.save(); ctx.translate(sx + 4 * s, sy + 4); ctx.scale(1, 0.34);
  const tg = ctx.createRadialGradient(0, 0, 2, 0, 0, 28 * s);
  tg.addColorStop(0, 'rgba(8,5,16,0.46)'); tg.addColorStop(1, 'rgba(8,5,16,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, 28 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const seed = Math.round(sx * 3 + sy);
  // gnarled trunk: tapered, bark ridges, root flare, two bare branches
  poly(ctx, [[sx - 6 * s, sy + 2], [sx - 3.4 * s, sy - 30 * s], [sx + 3.4 * s, sy - 30 * s], [sx + 6 * s, sy + 2], [sx + 2 * s, sy - 3 * s], [sx - 2 * s, sy - 3 * s]], '#5a4632', true);
  poly(ctx, [[sx - 6 * s, sy + 2], [sx - 3.4 * s, sy - 30 * s], [sx - 0.6 * s, sy - 30 * s], [sx - 1.6 * s, sy + 1]], '#7a5f42', false); // lit bark face
  ctx.strokeStyle = 'rgba(38,26,16,0.75)'; ctx.lineWidth = 1.5 * s; ctx.lineCap = 'round';
  for (const dx of [-3, 0.5, 3.4]) {
    ctx.beginPath(); ctx.moveTo(sx + dx * s, sy - 2 * s);
    ctx.quadraticCurveTo(sx + (dx + 1.2) * s, sy - 15 * s, sx + dx * 0.7 * s, sy - 28 * s); ctx.stroke();
  }
  ctx.strokeStyle = '#4c3a28'; ctx.lineWidth = 3.2 * s;
  ctx.beginPath(); ctx.moveTo(sx - 2 * s, sy - 24 * s); ctx.quadraticCurveTo(sx - 13 * s, sy - 34 * s, sx - 19 * s, sy - 44 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 2 * s, sy - 26 * s); ctx.quadraticCurveTo(sx + 12 * s, sy - 36 * s, sx + 18 * s, sy - 47 * s); ctx.stroke();
  ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(sx, sy - 29 * s); ctx.quadraticCurveTo(sx - 3 * s, sy - 42 * s, sx - 6 * s, sy - 52 * s); ctx.stroke();
  for (const dx of [-8, -3, 4, 9]) { // roots gripping the tile
    ctx.strokeStyle = 'rgba(60,44,30,0.9)'; ctx.lineWidth = 2.4 * s;
    ctx.beginPath(); ctx.moveTo(sx + dx * 0.4 * s, sy - 1);
    ctx.quadraticCurveTo(sx + dx * s, sy + 1, sx + dx * 1.5 * s, sy + 3.5 * s); ctx.stroke();
  }
  const leafCluster = (bx, by, r, tones) => {
    // scalloped multi-lobe cluster, not one smooth lollipop circle
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + hash(seed, i, 221) * 0.7;
      const lx = sx + (bx + Math.cos(ang) * r * 0.55) * s, ly = sy + (by + Math.sin(ang) * r * 0.42) * s;
      const lr = r * (0.5 + hash(i, seed, 222) * 0.22) * s;
      const cg = ctx.createRadialGradient(lx - lr * 0.35, ly - lr * 0.42, lr * 0.12, lx, ly, lr);
      cg.addColorStop(0, tones[0]); cg.addColorStop(0.55, tones[1]); cg.addColorStop(1, tones[2]);
      ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.fillStyle = cg; ctx.fill();
    }
    const cg = ctx.createRadialGradient(sx + (bx - r * 0.3) * s, sy + (by - r * 0.38) * s, r * s * 0.12,
      sx + bx * s, sy + by * s, r * s);
    cg.addColorStop(0, tones[0]); cg.addColorStop(0.55, tones[1]); cg.addColorStop(1, tones[2]);
    ctx.beginPath(); ctx.arc(sx + bx * s, sy + by * s, r * 0.82 * s, 0, Math.PI * 2); ctx.fillStyle = cg; ctx.fill();
  };
  if (pine) {
    for (let i = 0; i < 4; i++) { // jagged needle tiers, dark under-layer first
      const wdt = (32 - i * 6.5) * s, top = sy - (36 + i * 17) * s, bot = sy - (15 + i * 17) * s;
      for (const [dy, col] of [[4 * s, '#1f4d30'], [0, i % 2 ? '#2e6e42' : '#357a4a']]) {
        ctx.beginPath();
        ctx.moveTo(sx - wdt, bot + dy);
        for (let j = 1; j <= 6; j++) { // saw-tooth lower edge
          const fx = sx - wdt + (2 * wdt * j) / 6;
          ctx.lineTo(fx - wdt / 6, bot + dy + (j % 2 ? 3.4 * s : -1 * s));
          ctx.lineTo(fx, bot + dy - 2 * s);
        }
        ctx.lineTo(sx, top + dy); ctx.closePath();
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = 'rgba(18,40,24,0.55)'; ctx.lineWidth = 1.3; ctx.stroke();
      }
      poly(ctx, [[sx - wdt, bot], [sx, top], [sx - wdt * 0.25, bot - 2 * s]], 'rgba(170,235,160,0.30)', false);
      ctx.strokeStyle = 'rgba(20,56,34,0.65)'; ctx.lineWidth = 1.2;
      for (let j = 0; j < 7; j++) { // needle strokes
        const nx = sx + (hash(seed, i * 7 + j, 223) - 0.5) * wdt * 1.5;
        const ny = bot - hash(j, seed, 224) * (bot - top) * 0.55;
        ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + 3 * s, ny + 4 * s); ctx.stroke();
      }
    }
  } else {
    // back (dark) -> mid -> front (lit) canopy layers
    leafCluster(-13, -46, 19, ['#4c8a44', '#2f6334', '#1e4426']);
    leafCluster(14, -48, 18, ['#4c8a44', '#2f6334', '#1e4426']);
    leafCluster(0, -58, 23, ['#6faf58', '#3f7f3a', '#2a5a2c']);
    leafCluster(-16, -36, 14, ['#7cb45e', '#47763a', '#2c5228']);
    leafCluster(16, -37, 14, ['#86c068', '#4c8a44', '#2f6334']);
    leafCluster(-4, -68, 15, ['#8fce72', '#57a04c', '#35703a']);
    // leaf speckle in three tones + blossom, deterministic per tree
    for (let i = 0; i < 46; i++) {
      const lx = sx + (hash(seed, i, 225) - 0.5) * 58 * s;
      const ly = sy - (34 + hash(i, seed, 226) * 44) * s;
      ctx.fillStyle = ['rgba(190,240,150,0.55)', 'rgba(110,190,90,0.5)', 'rgba(30,80,40,0.5)'][i % 3];
      ctx.beginPath(); ctx.ellipse(lx, ly, 2.6 * s, 1.7 * s, hash(i, seed, 227) * 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e88bb0';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(sx + (hash(i, seed, 228) - 0.5) * 48 * s, sy - (38 + hash(seed, i, 229) * 36) * s, 2.3 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(74,124,58,0.8)'; ctx.lineWidth = 1.7 * s; // hanging vine
    ctx.beginPath(); ctx.moveTo(sx + 20 * s, sy - 42 * s);
    ctx.quadraticCurveTo(sx + 23 * s, sy - 30 * s, sx + 20 * s, sy - 20 * s); ctx.stroke();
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
function drawBush(ctx, sx, sy, s, seed) {
  ctx.save(); ctx.translate(sx + 3 * s, sy + 3); ctx.scale(1, 0.34);
  const tg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * s);
  tg.addColorStop(0, 'rgba(8,5,16,0.42)'); tg.addColorStop(1, 'rgba(8,5,16,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, 24 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const blobs = [[0, -16, 17], [-14, -10, 12], [14, -10, 12], [-7, -24, 12], [8, -23, 11], [0, -8, 13]];
  for (const [bx, by, r] of blobs) {
    const cg = ctx.createRadialGradient(sx + (bx - r * 0.35) * s, sy + (by - r * 0.42) * s, r * s * 0.15,
      sx + bx * s, sy + by * s, r * s);
    cg.addColorStop(0, '#7cb45e'); cg.addColorStop(0.55, '#47763a'); cg.addColorStop(1, '#2c5228');
    ctx.beginPath(); ctx.arc(sx + bx * s, sy + by * s, r * s, 0, Math.PI * 2);
    ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = 'rgba(23,16,31,0.3)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  for (let i = 0; i < 7; i++) { // berries / pale blossom dots
    ctx.fillStyle = i % 2 ? '#e88bb0' : '#f2d67c';
    ctx.beginPath();
    ctx.arc(sx + (hash(i, seed, 1) - 0.5) * 36 * s, sy - (8 + hash(i, seed, 2) * 20) * s, 2.1 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}
function drawBoulder(ctx, sx, sy, s, seed) {
  // big faceted cliff rock with a moss cap, layered planes not a blob
  ctx.save(); ctx.translate(sx + 4 * s, sy + 3); ctx.scale(1, 0.34);
  const tg = ctx.createRadialGradient(0, 0, 2, 0, 0, 30 * s);
  tg.addColorStop(0, 'rgba(8,5,16,0.45)'); tg.addColorStop(1, 'rgba(8,5,16,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, 30 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const j = (i) => (hash(seed, i, 3) - 0.5) * 6 * s;
  poly(ctx, [[sx - 26 * s, sy], [sx - 20 * s, sy - 26 * s], [sx - 4 * s + j(1), sy - 40 * s], [sx + 14 * s, sy - 34 * s], [sx + 26 * s, sy - 14 * s], [sx + 22 * s, sy]], '#8b94a4', true);
  poly(ctx, [[sx - 20 * s, sy - 26 * s], [sx - 4 * s + j(1), sy - 40 * s], [sx + 2 * s, sy - 18 * s], [sx - 8 * s, sy]], '#a8b0be', false); // lit facet
  poly(ctx, [[sx + 14 * s, sy - 34 * s], [sx + 26 * s, sy - 14 * s], [sx + 22 * s, sy], [sx + 6 * s, sy - 6 * s], [sx + 2 * s, sy - 18 * s]], '#626a7a', false); // shade facet
  ctx.strokeStyle = 'rgba(34,38,54,0.6)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(sx - 4 * s + j(1), sy - 40 * s); ctx.lineTo(sx + 2 * s, sy - 18 * s); ctx.lineTo(sx + 6 * s, sy - 6 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx - 16 * s, sy - 20 * s); ctx.lineTo(sx - 6 * s, sy - 24 * s); ctx.lineTo(sx - 9 * s, sy - 10 * s); ctx.stroke(); // crack
  for (let i = 0; i < 5; i++) { // moss cap + grass on top
    ctx.fillStyle = i % 2 ? 'rgba(110,168,84,0.9)' : 'rgba(74,124,58,0.9)';
    ctx.beginPath();
    ctx.ellipse(sx + (-12 + i * 6 + j(i + 4)) * s, sy - (36 - Math.abs(i - 2) * 3) * s, 6 * s, 3 * s, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(52,104,44,0.9)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const gx = sx + (-10 + i * 5) * s, gy = sy - 38 * s;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + 1, gy - 6 * s, gx + 3 * s, gy - 9 * s); ctx.stroke();
  }
}
function drawRuinWall(ctx, sx, sy, s, dir, seed) {
  // broken grey wall segment: jagged top, block joints, one arched gap,
  // moss at the foot. dir flips which way the wall runs.
  ctx.save(); ctx.translate(sx, sy); ctx.scale(dir * s, s);
  ctx.save(); ctx.translate(4, 3); ctx.scale(1, 0.34);
  const tg = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
  tg.addColorStop(0, 'rgba(8,5,16,0.42)'); tg.addColorStop(1, 'rgba(8,5,16,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const top = [[-30, -34], [-22, -46], [-12, -38], [-4, -52], [6, -44], [14, -50], [22, -40], [30, -44]];
  const pts = [[-30, 0], ...top, [30, 0]];
  const wg = ctx.createLinearGradient(-30, -52, 30, 0);
  wg.addColorStop(0, '#a8b0be'); wg.addColorStop(0.55, '#8b94a4'); wg.addColorStop(1, '#626a7a');
  poly(ctx, pts, wg, true);
  ctx.save();
  ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); ctx.clip();
  ctx.strokeStyle = 'rgba(34,38,54,0.5)'; ctx.lineWidth = 1.5;
  for (let r2 = 0; r2 < 4; r2++) {
    const yy = -10 - r2 * 11;
    ctx.beginPath(); ctx.moveTo(-30, yy); ctx.lineTo(30, yy - 3); ctx.stroke();
    for (let bx = -24 + (r2 % 2) * 9; bx < 30; bx += 18) {
      ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx, yy - 11); ctx.stroke();
    }
  }
  const ao = ctx.createLinearGradient(0, -18, 0, 0);
  ao.addColorStop(0, 'rgba(12,10,26,0)'); ao.addColorStop(1, 'rgba(12,10,26,0.45)');
  ctx.fillStyle = ao; ctx.fillRect(-30, -18, 60, 18);
  ctx.restore();
  // arched window gap, dark inside with a warm rim
  ctx.beginPath();
  ctx.moveTo(-6, -14); ctx.lineTo(-6, -30);
  ctx.quadraticCurveTo(0, -38, 6, -30);
  ctx.lineTo(6, -14); ctx.closePath();
  ctx.fillStyle = '#232038'; ctx.fill();
  ctx.strokeStyle = 'rgba(23,16,31,0.8)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,236,200,0.35)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-6, -30); ctx.quadraticCurveTo(0, -38, 6, -30); ctx.stroke();
  for (let i = 0; i < 6; i++) { // moss foot + fallen blocks
    ctx.fillStyle = 'rgba(84,140,70,0.75)';
    ctx.beginPath(); ctx.ellipse(-24 + hash(i, seed, 1) * 48, -3 - hash(i, seed, 2) * 8, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
  }
  poly(ctx, [[16, 2], [26, 2], [24, -6], [18, -7]], '#79818f', true);
  poly(ctx, [[-28, 2], [-20, 2], [-21, -5], [-27, -5]], '#8b94a4', true);
  ctx.restore();
}
function drawColumn(ctx, sx, sy, s, seed) {
  // snapped marble column: plinth, fluted shaft, tilted capital chunk
  ctx.save(); ctx.translate(sx, sy); ctx.scale(s, s);
  ctx.save(); ctx.translate(3, 3); ctx.scale(1, 0.34);
  const tg = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
  tg.addColorStop(0, 'rgba(8,5,16,0.42)'); tg.addColorStop(1, 'rgba(8,5,16,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  poly(ctx, [[-13, 0], [13, 0], [10, -7], [-10, -7]], '#79818f', true); // plinth
  const cg = ctx.createLinearGradient(-9, 0, 9, 0);
  cg.addColorStop(0, '#c2c8d1'); cg.addColorStop(0.5, '#a3aab6'); cg.addColorStop(1, '#6a7282');
  poly(ctx, [[-9, -7], [9, -7], [8, -44], [3, -50], [-4, -46], [-8, -38]], cg, true); // broken shaft
  ctx.strokeStyle = 'rgba(52,58,74,0.55)'; ctx.lineWidth = 1.4;
  for (const fx of [-5, -1.5, 2, 5.5]) {
    ctx.beginPath(); ctx.moveTo(fx, -9); ctx.lineTo(fx * 0.9, -42); ctx.stroke();
  }
  poly(ctx, [[10, 1], [24, 1], [22, -6], [12, -8]], '#99a1ad', true); // fallen capital
  ctx.fillStyle = 'rgba(84,140,70,0.8)';
  ctx.beginPath(); ctx.ellipse(-6, -46, 6, 3, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(16, -7, 6, 2.6, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawReeds(ctx, sx, sy, s, seed, t) {
  ctx.strokeStyle = 'rgba(52,120,70,0.95)';
  ctx.lineWidth = 2.2 * s; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const rx = sx + (i - 2.5) * 5 * s, sway = Math.sin(t / 700 + seed + i) * 2;
    const rh = (20 + hash(i, seed, 1) * 12) * s;
    ctx.beginPath(); ctx.moveTo(rx, sy);
    ctx.quadraticCurveTo(rx + sway * 0.4, sy - rh * 0.6, rx + sway, sy - rh); ctx.stroke();
    if (i % 2 === 0) { // cattail head
      ctx.fillStyle = '#7a5230';
      ctx.beginPath(); ctx.ellipse(rx + sway, sy - rh + 3 * s, 2.2 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}
// props pinned to tile corners so they never hide a unit on the tile centre
const PROPS = [
  { x: 1, y: 0, dx: -26, dy: -4, kind: 'wall', dir: 1 },
  { x: 9, y: 0, dx: 26, dy: -4, kind: 'wall', dir: -1 },
  { x: 0, y: 2, dx: -24, dy: 0, kind: 'column' },
  { x: 12, y: 2, dx: 24, dy: 0, kind: 'boulder' },
  { x: 0, y: 4, dx: -26, dy: 2, kind: 'boulder' },
  { x: 12, y: 4, dx: 26, dy: 2, kind: 'pine' },
  { x: 1, y: 5, dx: -24, dy: 2, kind: 'bush' },
  { x: 11, y: 5, dx: 24, dy: 2, kind: 'bush' },
  { x: 2, y: 5, dx: 26, dy: 4, kind: 'reeds' },
  { x: 10, y: 5, dx: -26, dy: 4, kind: 'reeds' },
  { x: 5, y: 6, dx: 24, dy: -2, kind: 'torch' },
  { x: 7, y: 7, dx: -24, dy: -2, kind: 'torch' },
  { x: 1, y: 8, dx: -26, dy: 2, kind: 'round' },
  { x: 11, y: 8, dx: 26, dy: 2, kind: 'round' },
  { x: 0, y: 9, dx: -22, dy: 4, kind: 'bush' },
  { x: 12, y: 9, dx: 22, dy: 4, kind: 'bush' },
  { x: 0, y: 10, dx: -8, dy: 4, kind: 'banner' },
  { x: 12, y: 10, dx: 4, dy: 4, kind: 'banner' },
  { x: 4, y: 2, dx: -26, dy: -2, kind: 'torch' },
  { x: 8, y: 2, dx: 26, dy: -2, kind: 'torch' },
  { x: 3, y: 8, dx: 26, dy: 6, kind: 'bush' },
  { x: 9, y: 9, dx: -26, dy: 6, kind: 'boulder' },
  { x: 2, y: 10, dx: -24, dy: 4, kind: 'bush' },
  { x: 10, y: 10, dx: 24, dy: 4, kind: 'boulder' },
  { x: 0, y: 7, dx: -22, dy: 6, kind: 'reeds' },
  { x: 12, y: 6, dx: 22, dy: 6, kind: 'reeds' },
];
function drawPropsFor(ctx, s, t) {
  for (const p of PROPS) {
    if (p.x + p.y !== s) continue;
    const { sx, sy } = isoToScreen(p.x, p.y);
    const px = sx + p.dx, py = sy + p.dy, seed = p.x * 7 + p.y * 13;
    if (p.kind === 'torch') drawTorch(ctx, px, py, t, seed);
    else if (p.kind === 'pine') drawTree(ctx, px, py, 0.72, true);
    else if (p.kind === 'round') drawTree(ctx, px, py, 0.68, false);
    else if (p.kind === 'banner') drawBannerPost(ctx, px, py, t, seed);
    else if (p.kind === 'bush') drawBush(ctx, px, py, 0.82, seed);
    else if (p.kind === 'boulder') drawBoulder(ctx, px, py, 0.85, seed);
    else if (p.kind === 'wall') drawRuinWall(ctx, px, py, 0.85, p.dir || 1, seed);
    else if (p.kind === 'column') drawColumn(ctx, px, py, 0.85, seed);
    else if (p.kind === 'reeds') drawReeds(ctx, px, py + 10, 0.85, seed, t);
  }
}
// sprite heights at BOARD_SCALE + HP-bar gap; heroes 1.18x on board (art.js)
const HEAD_TOP = { boss: 118, mage: 108, knight: 100, husk: 84, archer: 97, acolyte: 86, cleric: 97 };
function hpBar(ctx, unit, sx, sy, w) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  // v7 readability: taller bar, white+ink double outline, quarter ticks,
  // 13px number with dark halo — reads at 300px thumbnail
  ctx.beginPath(); ctx.roundRect(sx - w / 2 - 3.5, sy - 9.5, w + 7, 19, 7);
  ctx.fillStyle = 'rgba(10,7,18,0.94)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,220,0.9)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(sx - w / 2 - 1.5, sy - 7.5, w + 3, 15, 5.5);
  ctx.strokeStyle = 'rgba(5,3,12,0.95)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (frac > 0) {
    const hg = ctx.createLinearGradient(0, sy - 6, 0, sy + 6);
    if (unit.side === 'party') { hg.addColorStop(0, '#b8ffc4'); hg.addColorStop(0.5, '#57d977'); hg.addColorStop(1, '#278a44'); }
    else { hg.addColorStop(0, '#ffc9b8'); hg.addColorStop(0.5, '#ff6b5e'); hg.addColorStop(1, '#c22e24'); }
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 6, Math.max(7, w * frac), 12, 4.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.roundRect(sx - w / 2 + 1.5, sy - 5, Math.max(0, w * frac - 3), 3.6, 1.8); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(10,7,18,0.55)'; ctx.lineWidth = 1.4;
  for (const f of [0.25, 0.5, 0.75]) {
    ctx.beginPath(); ctx.moveTo(sx - w / 2 + w * f, sy - 6); ctx.lineTo(sx - w / 2 + w * f, sy + 6); ctx.stroke();
  }
  ctx.font = '900 13px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(8,5,16,0.95)';
  ctx.strokeText(String(unit.hp), sx, sy + 0.5);
  ctx.fillStyle = '#fff'; ctx.fillText(String(unit.hp), sx, sy + 0.5);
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
            hl.set(key(tile.x, tile.y), { fill: 'rgba(62,230,255,0.10)', border: '#3ee6ff', dot: true });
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
    ctx.fillStyle = 'rgba(255,52,8,0.18)';
    ctx.fillRect(sx - TW / 2, sy - TH / 2, TW, TH);
    ctx.strokeStyle = 'rgba(110,0,12,0.38)';
    ctx.lineWidth = 7;
    for (let i = -3; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 14 - 11, sy + 16);
      ctx.lineTo(sx + i * 14 + 11, sy - 16);
      ctx.stroke();
    }
    ctx.restore();
    diamond(ctx, sx, sy, TW - 5, TH - 3);
    ctx.strokeStyle = '#ffd23d';
    ctx.lineWidth = 4;
    ctx.stroke();
    // warning badge at the front vertex, clear of the unit standing centre
    ctx.beginPath();
    ctx.arc(sx, sy + 14, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#c81e08';
    ctx.fill();
    ctx.strokeStyle = '#ffd23d';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    text(ctx, '!', sx, sy + 15, 14, '#fff3c4', 'center', '900', 'Arial, sans-serif');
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
  tiltStrip(ctx, 58, 118, true);   // far edge (tower tops) softens
  tiltStrip(ctx, 602, 652, false); // near edge (cliff foot / sea) softens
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

  // popups (damage numbers, labels) — stacked ~20px higher than v7 so the
  // pill clears the target's HP bar (it sat on Husk 21 in battle); clamped
  // so the damage glyph stays below the top panel. A multi-part label
  // (BACK +30% · LOW GROUND -10%) wraps to two lines and its pill shifts
  // right beside the HP bar: above a back-row boss bar there are only
  // ~33px to the top panel, so a one-line pill raised straight up would
  // cover the boss HP number instead of clearing it.
  for (const p of view.popups) {
    const { sx, sy } = isoToScreen(p.x, p.y);
    const hit = state.units.find((u) => u.alive && u.x === p.x && u.y === p.y);
    const topY = sy - (hit ? (HEAD_TOP[hit.job] ?? 90) : 90);
    const yy = Math.max(82, topY - 72) - p.rise;
    let px = Math.max(235, Math.min(1045, sx + (hit && hit.job === 'boss' ? 96 : 72)));
    const lines = p.label ? p.label.split(' · ') : [];
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.ttl));
    if (lines.length) { // dark pill behind the rule label so it never merges with tiles
      ctx.font = '900 21px Georgia, serif';
      const lw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 26;
      if (lines.length > 1 && hit) {
        // pill left edge clear of the target HP bar, right edge clear of
        // the right panel (x 1128)
        px = Math.min(1118 - lw / 2,
          Math.max(px, sx + (hit.job === 'boss' ? 58 : 35) + lw / 2));
      }
      ctx.beginPath(); ctx.roundRect(px - lw / 2, yy + 20, lw, lines.length > 1 ? 58 : 30, 9);
      ctx.fillStyle = 'rgba(16,10,28,0.88)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.75)'; ctx.lineWidth = 1.8; ctx.stroke();
    }
    outlinedText(ctx, p.text, px, yy, p.big ? 50 : 34, p.color);
    lines.forEach((l, i) => outlinedText(ctx, l, px, yy + 36 + i * 25, 21, '#ffe9a8'));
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
        drawTile(c, state, x, y, t);
      }
    }
    drawHeightShadows(c);
    for (const [k, hl] of highlights) {
      const [hx, hy] = k.split(',').map(Number);
      drawHighlight(c, hx, hy, hl);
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
        ctx.ellipse(sx, sy + 4, 33 * (u.job === 'boss' ? 1.35 : 1), 13.5 * (u.job === 'boss' ? 1.35 : 1), 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,209,102,0.35)'; ctx.lineWidth = 8; ctx.stroke(); // soft halo
        ctx.beginPath();
        ctx.ellipse(sx, sy + 4, 33 * (u.job === 'boss' ? 1.35 : 1), 13.5 * (u.job === 'boss' ? 1.35 : 1), 0, 0, Math.PI * 2);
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
        ctx.ellipse(sx, sy + 4, 34 * (u.job === 'boss' ? 1.3 : 1), 14 * (u.job === 'boss' ? 1.3 : 1), 0, 0, Math.PI * 2);
        ctx.strokeStyle = unit && unit.job === 'cleric' && view.mode === 'ability' ? '#3ddc84' : '#ff4030';
        ctx.lineWidth = 4.2;
        ctx.stroke();
      }
      drawBaseDisc(ctx, u, sx, sy, 0.90);
      drawFacingArrow(ctx, u, sx, sy, 0.90);
      drawUnit(ctx, u, sx, sy + 6, BOARD_SCALE, t, { ...view, board: true });
      // HP bars are drawn in a final pass below: inside this diagonal loop
      // a bar could be painted over by a front unit, a prop, or the
      // telegraph overlay (the Mage's bar vanished behind striped tiles)
    }
  }

  drawTelegraphOverlay(ctx, state);
  // units standing in the blast zone again over the overlay stripes: the
  // re-striped front/side tiles chopped the centre Husk's body into the
  // orange (only 7/8 units read in the battle shot). Feet stay grounded by
  // the base disc; rings/markers/HP bars still land in the passes below.
  if (state.telegraph) {
    const blast = new Set(state.telegraph.tiles.map((tile) => tile.x + ',' + tile.y));
    const caught = state.units.filter((u) => u.alive && blast.has(u.x + ',' + u.y))
      .sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.y - b.y);
    for (const u of caught) {
      const { sx, sy } = posOf(u);
      drawBaseDisc(ctx, u, sx, sy, 0.90);
      drawUnit(ctx, u, sx, sy + 6, BOARD_SCALE, t, { ...view, board: true });
    }
  }
  // active/target rings again over the blast stripes so they stay readable
  for (const u of state.units) {
    if (!u.alive || state.phase !== 'play') continue;
    const isActive = unit && u.id === unit.id;
    if (!isActive && !targetIds.has(u.id)) continue;
    const { sx, sy } = posOf(u);
    ctx.beginPath();
    ctx.ellipse(sx, sy + 4, 34 * (u.job === 'boss' ? 1.3 : 1), 14 * (u.job === 'boss' ? 1.3 : 1), 0, 0, Math.PI * 2);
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
    drawBaseRingFront(ctx, u, sx, sy, 0.90);
    drawFacingArrow(ctx, u, sx, sy, 0.90);
  }
  for (const u of markers) {
    const { sx, sy } = posOf(u);
    // clamp below the top panel: a back-row boss's bar would sit off-screen
    hpBar(ctx, u, sx, Math.max(80, sy - (HEAD_TOP[u.job] ?? 90)), u.job === 'boss' ? 100 : 54);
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
  text(ctx, 'STAIR OF THE', 22, 25, 18.5, '#ffd166');
  text(ctx, 'DROWNED BELL', 22, 48, 18.5, '#fff3d6');
  text(ctx, 'high ground hits harder', 188, 37, 14.5, '#cbb8e8', 'left', 'italic 600');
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
  text(ctx, 'Cyan outline = move', cxp, 452, 12.5, '#8ff2ff', 'center', '700', 'Arial, sans-serif');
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
  text(ctx, 'on the roof platform', cxp, 159, 12, '#cbb8e8', 'center', 'italic 600');
  if (state.telegraph) {
    ctx.beginPath(); ctx.roundRect(1130, 174, 134, 66, 10);
    ctx.fillStyle = 'rgba(255,60,20,0.45)'; ctx.fill();
    ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, '! TOLLING DOOM', cxp, 192, 14, '#ffe9a8', 'center', '900', 'Arial, sans-serif');
    text(ctx, '3×3 striped blast', cxp, 212, 12.5, '#fff', 'center', '900', 'Arial, sans-serif');
    text(ctx, 'next turn — move!', cxp, 229, 11.5, '#fff', 'center', '700', 'Arial, sans-serif');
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
    ctx.beginPath(); ctx.roundRect(716, 660, 344, 42, 10);
    ctx.fillStyle = 'rgba(255,90,40,0.28)'; ctx.fill();
    ctx.strokeStyle = '#ffb03d'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, view.forecast, 888, 681, 15.5, '#ffe9a8', 'center', '900', 'Arial, sans-serif');
  }
  text(ctx, 'HIGH GROUND +15%/LEVEL', 1170, 671, 13.5, '#a8ffc9', 'center', '900', 'Arial, sans-serif');
  text(ctx, 'FLANK +15% · BACK +30%', 1170, 694, 13.5, '#ffd166', 'center', '900', 'Arial, sans-serif');
}

function drawHelp(ctx) {
  panel(ctx, 330, 120, 620, 480, 'rgba(18,12,30,0.97)');
  outlinedText(ctx, 'HOW TO CLIMB', 640, 162, 34, '#ffd166');
  const lines = [
    'One wide causeway, four heights, a flooded canal, one stone bridge.',
    'Your four climbers act in speed order — watch the ribbon.',
    '',
    'CLICK a cyan-outlined tile to move (climbing and flood cost extra).',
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
