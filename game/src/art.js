// art.js — chibi painterly canvas units: head ~40% of height, layered
// bezier forms, soft 3-tone shading (base / shadow side / top-left
// highlight) + warm rim light, thin dark-brown outline, oversized job
// weapon, tiny boots. Silhouette + team colour read at thumbnail size;
// the Bell Warden looms larger than everyone. 100% original procedural
// art — proportions and technique only, no copied characters or assets.
const INK = 'rgba(64,40,28,0.78)'; // soft dark-brown outline, never black (v4: thinner/softer)
const GOLD = '#e9b949', GOLD_HI = '#ffe9a8', GOLD_LO = '#a87c2a';

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}
// smooth closed path through points (midpoint quadratics = painterly blobs)
function blobPath(ctx, pts) {
  const n = pts.length;
  ctx.beginPath();
  let mx = (pts[0][0] + pts[n - 1][0]) / 2, my = (pts[0][1] + pts[n - 1][1]) / 2;
  ctx.moveTo(mx, my);
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[(i + 1) % n];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.closePath();
}
// one painterly form: base fill, clipped shadow side + highlight, outline
function form(ctx, pts, base, o = {}) {
  blobPath(ctx, pts);
  if (base.startsWith('#') && o.flat !== true) {
    // painterly multi-stop gradient: lit top, mid tone, shaded foot
    let mnY = 1e9, mxY = -1e9;
    for (const [, y] of pts) { mnY = Math.min(mnY, y); mxY = Math.max(mxY, y); }
    const g = ctx.createLinearGradient(0, mnY, 0, mxY);
    g.addColorStop(0, shade(base, 1.16)); g.addColorStop(0.38, shade(base, 1.04));
    g.addColorStop(0.72, base); g.addColorStop(1, shade(base, 0.74));
    ctx.fillStyle = g;
  } else ctx.fillStyle = base;
  ctx.fill();
  if (base.startsWith('#') && o.flat !== true) {
    ctx.save(); blobPath(ctx, pts); ctx.clip();
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const [x, y] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const w = maxX - minX, h = maxY - minY;
    // soft radial shadow mass (right/lower) + painterly mid tone + highlight:
    // radial gradients feather the edges so no hard ellipse rim shows.
    const soft = (cx, cy, r, color, alpha) => {
      const rg = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = alpha; ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    };
    soft(maxX - w * 0.05, minY + h * 0.66, Math.max(w, h) * 0.62, shade(base, o.sh ?? 0.7), o.shA ?? 0.5);
    soft(minX + w * 0.42, minY + h * 0.44, Math.max(w, h) * 0.5, shade(base, 1.1), 0.32); // mid tone
    soft(minX + w * 0.28, minY + h * 0.2, Math.max(w, h) * 0.46, shade(base, o.hi ?? 1.3), o.hiA ?? 0.52);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if (o.stroke !== false) {
    blobPath(ctx, pts);
    ctx.strokeStyle = o.ink || INK; ctx.lineWidth = o.lw ?? 1.35;
    ctx.lineJoin = 'round'; ctx.stroke();
  }
  if (o.rim) { // warm rim light along the lit (left) edge
    ctx.beginPath();
    const rp = o.rim;
    ctx.moveTo(rp[0][0], rp[0][1]);
    for (let i = 1; i < rp.length - 1; i++) ctx.quadraticCurveTo(rp[i][0], rp[i][1], (rp[i][0] + rp[i + 1][0]) / 2, (rp[i][1] + rp[i + 1][1]) / 2);
    ctx.lineTo(rp[rp.length - 1][0], rp[rp.length - 1][1]);
    ctx.strokeStyle = 'rgba(255,224,170,0.28)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke(); // halo pass
    ctx.beginPath();
    ctx.moveTo(rp[0][0], rp[0][1]);
    for (let i = 1; i < rp.length - 1; i++) ctx.quadraticCurveTo(rp[i][0], rp[i][1], (rp[i][0] + rp[i + 1][0]) / 2, (rp[i][1] + rp[i + 1][1]) / 2);
    ctx.lineTo(rp[rp.length - 1][0], rp[rp.length - 1][1]);
    ctx.strokeStyle = 'rgba(255,232,185,0.85)'; ctx.lineWidth = 1.5; ctx.stroke(); // crisp rim core
  }
}
function ell(ctx, x, y, rx, ry, fill, o = {}) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, o.rot || 0, 0, 7);
  ctx.fillStyle = fill; ctx.fill();
  if (fill.startsWith('#') && o.flat !== true) {
    ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, o.rot || 0, 0, 7); ctx.clip();
    const softE = (cx, cy, r, color, alpha) => {
      const rg = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = alpha; ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    };
    softE(x + rx * 0.55, y + ry * 0.5, Math.max(rx, ry) * 1.05, shade(fill, 0.72), 0.48);
    softE(x - rx * 0.38, y - ry * 0.48, Math.max(rx, ry) * 0.85, shade(fill, 1.32), 0.52);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if (o.stroke !== false) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, o.rot || 0, 0, 7); ctx.strokeStyle = INK; ctx.lineWidth = o.lw ?? 1.35; ctx.stroke(); }
}
// tapered sleeve/arm: brown under-stroke, colour, thin top highlight
function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = INK; ctx.lineWidth = w + 2.0; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  if (color.startsWith('#')) {
    ctx.beginPath(); ctx.moveTo(x1 - w * 0.18, y1 - w * 0.22); ctx.lineTo(x2 - w * 0.18, y2 - w * 0.22);
    ctx.strokeStyle = shade(color, 1.3); ctx.globalAlpha = 0.55; ctx.lineWidth = w * 0.34; ctx.stroke(); ctx.globalAlpha = 1;
  }
}
function line(ctx, pts, color, w = 1.5, alpha = 1) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke(); ctx.globalAlpha = 1;
}
function gem(ctx, x, y, r, color) {
  form(ctx, [[x, y - r], [x + r * 0.72, y], [x, y + r], [x - r * 0.72, y]], color, { lw: 1.3 });
  ell(ctx, x - r * 0.22, y - r * 0.3, r * 0.2, r * 0.3, 'rgba(255,255,255,0.85)', { stroke: false, flat: true });
}
function star(ctx, x, y, r, color) {
  form(ctx, [[x, y - r], [x + r * 0.28, y - r * 0.28], [x + r, y], [x + r * 0.28, y + r * 0.28], [x, y + r], [x - r * 0.28, y + r * 0.28], [x - r, y], [x - r * 0.28, y - r * 0.28]], color, { stroke: false, flat: true });
}

// ---- shared body parts (unit space: feet y=0, head centre y=-80) ----
function boots(ctx, color, o = {}) {
  for (const sgn of [-1, 1]) {
    const x = sgn * 9.5;
    form(ctx, [[x - 7, -13], [x + 6, -13], [x + 8.5, -4], [x + 9, -0.5], [x - 7.5, -0.5], [x - 8, -6]], sgn < 0 ? shade(color, 0.82) : color);
    form(ctx, [[x - 7.6, -4.6], [x + 8.8, -4.6], [x + 9, -0.5], [x - 7.5, -0.5]], shade(color, 0.58), { stroke: false }); // sole shadow
    form(ctx, [[x - 7.4, -13.4], [x + 6.4, -13.4], [x + 6.8, -9.6], [x - 7, -9.6]], o.cuff || shade(color, 1.22)); // cuff
    if (o.trim) line(ctx, [[x - 7, -10.2], [x, -9.2], [x + 6.6, -10.2]], o.trim, 1.6);
  }
}
function shoeTips(ctx, color, spread = 11) { // feet peeking under a robe hem
  for (const sgn of [-1, 1]) {
    const x = sgn * spread;
    form(ctx, [[x - 6.5, -5], [x + 5.5, -5], [x + 8, -0.5], [x - 7, -0.5]], sgn < 0 ? shade(color, 0.85) : color, { lw: 1.3 });
    form(ctx, [[x - 6.8, -2.6], [x + 7.6, -2.6], [x + 8, -0.5], [x - 7, -0.5]], shade(color, 0.55), { stroke: false });
  }
}
function cape(ctx, color, sway, o = {}) {
  const hem = o.long ? -4 : -12;
  form(ctx, [[-15, -60], [15, -60], [23 + sway, hem - 8], [15 + sway * 0.6, hem + 3], [6, hem - 4], [-2, hem + 4], [-11, hem - 4], [-23 + sway, hem - 8]], shade(color, 0.8),
    { grad: true, lw: 1.3, ink: 'rgba(58,34,22,0.78)', rim: [[-15, -58], [-21 + sway * 0.5, -34], [-22 + sway, hem - 6]] });
  form(ctx, [[-13, -58], [-2, -58], [-4, hem + 2], [-11, hem - 4], [-20 + sway, hem - 7]], shade(color, 1.02), { stroke: false, hiA: 0.35 });
  line(ctx, [[4, -56], [7 + sway * 0.5, -34], [8 + sway * 0.7, hem - 2]], shade(color, 0.55), 1.6, 0.7); // fold
  line(ctx, [[-6, -56], [-8 + sway * 0.4, -34], [-9 + sway * 0.6, hem - 1]], shade(color, 0.6), 1.4, 0.6);
  line(ctx, [[1, -57], [2 + sway * 0.5, -33], [3 + sway * 0.7, hem - 3]], shade(color, 1.18), 1.5, 0.55); // fold highlight
  if (o.trim) line(ctx, [[-21 + sway, hem - 5], [-11, hem - 1], [-2, hem + 6], [6, hem - 1], [15 + sway * 0.6, hem + 5], [22 + sway, hem - 5]], o.trim, 2, 0.9);
}
// cape panel over the torso when facing away (FFT back view = mostly cape)
function backCape(ctx, color, sway, o = {}) {
  const top = o.top ?? -62, hem = o.hem ?? -10, w = o.w ?? 20;
  form(ctx, [[-w + 4, top], [w - 4, top], [w + sway * 0.6, hem - 6], [w * 0.55, hem + 3], [0, hem - 3], [-w * 0.55, hem + 3], [-w + sway * 0.6, hem - 6]], color,
    { grad: true, lw: 1.25, ink: 'rgba(58,34,22,0.74)',
      rim: [[-w + 3, top + 6], [-w + 1 + sway * 0.4, (top + hem) / 2], [-w + 2 + sway * 0.6, hem - 4]] });
  // shoulder yoke shading + hem shadow band (cloth weight, not a sticker)
  form(ctx, [[-w + 5, top + 1], [w - 5, top + 1], [w - 7, top + 11], [0, top + 15], [-w + 7, top + 11]], shade(color, 0.82), { stroke: false, hiA: 0.25 });
  form(ctx, [[-w + 2 + sway * 0.6, hem - 9], [w - 2 + sway * 0.6, hem - 9], [w * 0.55, hem + 3], [0, hem - 3], [-w * 0.55, hem + 3]], shade(color, 0.78), { stroke: false, hiA: 0.2 });
  // three fold lines: dark valley + adjacent highlight ridge
  for (const f of [-0.45, 0, 0.45]) {
    line(ctx, [[w * f, top + 5], [w * (f * 1.12) + sway * 0.45, (top + hem) / 2], [w * (f * 1.25) + sway * 0.6, hem - 3]], shade(color, 0.58), 1.7, 0.72);
    line(ctx, [[w * f + 2.6, top + 6], [w * (f * 1.12) + 2.8 + sway * 0.45, (top + hem) / 2], [w * (f * 1.25) + 3 + sway * 0.6, hem - 4]], shade(color, 1.22), 1.4, 0.5);
  }
  // faint cool rim on the shadow (right) edge
  line(ctx, [[w - 3, top + 7], [w - 1 + sway * 0.5, (top + hem) / 2], [w - 2 + sway * 0.6, hem - 5]], 'rgba(190,205,255,0.4)', 1.3, 0.8);
  if (o.trim) line(ctx, [[-w + 2 + sway * 0.6, hem - 4], [-w * 0.55, hem + 4.5], [0, hem - 1.5], [w * 0.55, hem + 4.5], [w - 2 + sway * 0.6, hem - 4]], o.trim, 2, 0.9);
}
// big chibi head: round face, layered scalloped fringe, long side locks,
// tiny dot eyes; full hair mass + strand curves when facing away.
function head(ctx, skin, hair, away, o = {}) {
  const hy = o.y ?? -80;
  if (!away && o.backHair !== false) // hair mass behind shoulders
    form(ctx, [[-19, hy - 8], [-13, hy - 19], [0, hy - 22], [13, hy - 19], [19, hy - 8], [20, hy + 14], [14, hy + (o.lock ?? 22)], [8, hy + 12], [-8, hy + 12], [-14, hy + (o.lock ?? 22)], [-20, hy + 14]], shade(hair, 0.82));
  ell(ctx, 0, hy, 17.5, 16.5, skin); // face
  ell(ctx, 0, hy + 9, 11, 8, shade(skin, 0.94), { stroke: false, flat: true }); // soft jaw shade
  if (away) {
    form(ctx, [[-18, hy + 6], [-19, hy - 10], [-11, hy - 20], [2, hy - 22], [14, hy - 18], [19, hy - 6], [18, hy + 12], [12, hy + (o.lock ?? 24)], [6, hy + 14], [0, hy + (o.lock ?? 24)], [-6, hy + 14], [-13, hy + (o.lock ?? 24)], [-18, hy + 12]], hair,
      { grad: true, lw: 1.25, ink: 'rgba(58,34,22,0.74)', rim: [[-17, hy - 8], [-18, hy + 6], [-16, hy + 16]] });
    for (const dx of [-13, -8, -3, 3, 8, 13]) // strand valleys + highlight strands
      line(ctx, [[dx, hy - 16], [dx * 1.22, hy - 1], [dx * 1.12, hy + 16]], shade(hair, 0.66), 1.35, 0.6);
    for (const dx of [-10.5, -5.5, 0, 5.5, 10.5])
      line(ctx, [[dx, hy - 17], [dx * 1.2, hy - 3], [dx * 1.1, hy + 13]], shade(hair, 1.32), 1.5, 0.55);
    line(ctx, [[-13, hy - 14], [-5, hy - 19], [4, hy - 18]], shade(hair, 1.38), 2.4, 0.8); // shine band
    line(ctx, [[15, hy - 12], [17, hy + 2], [15, hy + 14]], 'rgba(190,205,255,0.38)', 1.3, 0.8); // cool rim
    return;
  }
  // side locks, tapered, over the shoulders
  for (const sgn of [-1, 1]) {
    form(ctx, [[sgn * 12, hy - 15], [sgn * 19, hy - 10], [sgn * 19.5, hy + 8], [sgn * 16, hy + (o.lock ?? 22)], [sgn * 12.5, hy + 10], [sgn * 13, hy - 6]], sgn < 0 ? shade(hair, 1.05) : hair);
    line(ctx, [[sgn * 16.5, hy - 8], [sgn * 17, hy + 4], [sgn * 15.5, hy + 16]], shade(hair, 0.66), 1.4, 0.6);
  }
  // scalloped fringe: five overlapping locks
  form(ctx, [[-17.5, hy - 6], [-16, hy - 16], [-7, hy - 21.5], [4, hy - 21.5], [14, hy - 18], [17.5, hy - 7], [12, hy - 12], [8.5, hy - 5.5], [4, hy - 12.5], [0, hy - 6], [-4.5, hy - 12.5], [-8.5, hy - 5.5], [-12.5, hy - 12]], hair,
    { rim: [[-16, hy - 12], [-11, hy - 19], [-3, hy - 21]] });
  line(ctx, [[-12, hy - 15.5], [-4, hy - 19], [5, hy - 18.5]], shade(hair, 1.38), 2.8, 0.85); // shine band
  line(ctx, [[8, hy - 17], [13, hy - 13]], shade(hair, 0.7), 1.5, 0.6);
  if (o.noFace) return;
  // tiny face: dot eyes, mini brows, button mouth, blush
  for (const sgn of [-1, 1]) {
    ell(ctx, sgn * 6.2, hy + 3.5, 1.9, 2.9, o.eye || '#3a2418', { stroke: false, flat: true });
    ell(ctx, sgn * 6.2 - 0.6, hy + 2.3, 0.75, 1.05, '#fff', { stroke: false, flat: true });
    line(ctx, [[sgn * 3.6, hy - 1.6], [sgn * 6.4, hy - 2.4], [sgn * 9, hy - 1.8]], shade(hair, 0.75), 1.4, 0.85);
    ell(ctx, sgn * 11.5, hy + 8.5, 3.6, 2.1, 'rgba(244,140,120,0.42)', { stroke: false, flat: true });
  }
  ell(ctx, 0, hy + 7.6, 1, 0.8, shade(skin, 0.82), { stroke: false, flat: true });
  line(ctx, [[-2.4, hy + 11.4], [0, hy + 12.8], [2.4, hy + 11.4]], 'rgba(120,64,44,0.9)', 1.5);
}
function hand(ctx, x, y, skin, r = 4.4) { ell(ctx, x, y, r, r * 0.92, skin); }
function pauldron(ctx, x, y, base, trim) {
  form(ctx, [[x - 11, y + 6], [x - 11.5, y - 4], [x - 4, y - 10], [x + 6, y - 9.5], [x + 11.5, y - 2], [x + 10, y + 7], [x, y + 9.5]], base,
    { rim: [[x - 10.5, y - 2], [x - 6, y - 8.5], [x + 1, y - 10]] });
  form(ctx, [[x - 10.5, y + 3.5], [x + 10.5, y + 3.5], [x + 10, y + 8.5], [x, y + 11], [x - 10, y + 8.5]], shade(base, 0.8)); // lower plate
  if (trim) line(ctx, [[x - 10, y + 4.6], [x, y + 7.4], [x + 10, y + 4.6]], trim, 1.8);
  ell(ctx, x - 4.5, y - 5.5, 4.4, 2.8, 'rgba(255,255,255,0.5)', { stroke: false, flat: true, rot: -0.4 });
}

export function unitScale(unit) {
  return unit.job === 'boss' ? 1.35 : 0.95; // pick-ellipse scale; boss looms ~1.4x
}

function drawUnitRaw(ctx, unit, sx, sy, scale, t, opts = {}) {
  const s = scale * unitScale(unit);
  const flip = (unit.facing === 'N' || unit.facing === 'E') ? 1 : -1;
  const away = unit.facing === 'N' || unit.facing === 'E';
  const bob = opts.still ? 0 : Math.sin(t / 520 + unit.id * 1.7) * 1.25; // idle bob, eased
  const sway = opts.still ? 0 : Math.sin(t / 760 + unit.id * 2.1) * 2.2;
  const breath = opts.still ? 0 : Math.sin(t / 900 + unit.id * 2.6) * 0.013; // breathing scaleY
  const c = unit.color, a = unit.accent;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.save(); ctx.translate(3.5 * s, 5); ctx.scale(1, 0.34); // soft contact shadow + AO core
  for (const [r, a0] of [[40, 0.34], [26, 0.5]]) {
    const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, r * s);
    sg.addColorStop(0, `rgba(8,5,16,${a0})`); sg.addColorStop(0.6, `rgba(8,5,16,${a0 * 0.55})`); sg.addColorStop(1, 'rgba(8,5,16,0)');
    ctx.beginPath(); ctx.arc(0, 0, r * s, 0, 7); ctx.fillStyle = sg; ctx.fill();
  }
  ctx.restore();
  ctx.scale(flip * s, s * (1 + breath));
  ctx.translate(0, bob);
  const skin = unit.side === 'party' ? '#f6cfA4' : '#cdbfa6';
  const skinC = '#f6cfa4';

  if (unit.job === 'knight' || unit.job === 'husk') {
    const knight = unit.job === 'knight';
    const armor = knight ? '#8fb0d9' : '#a5663f';
    const cloth = knight ? '#2c5ea8' : '#6e3b2a';
    cape(ctx, knight ? '#b23a3a' : '#4a2c20', sway, { trim: knight ? GOLD : null });
    boots(ctx, knight ? '#54688a' : '#4c3423', { trim: knight ? GOLD : null });
    // faulds: three layered skirt plates over the hips
    for (let i = 0; i < 3; i++) {
      const y = -27 + i * 6, w = 16.5 + i * 1.6;
      form(ctx, [[-w, y - 6], [w, y - 6], [w - 1, y + 2.5], [0, y + 5], [-w + 1, y + 2.5]], shade(i % 2 ? cloth : armor, 0.92 - i * 0.05));
    }
    // cuirass: rounded barrel chest, plate bands, gold trim
    form(ctx, [[-17, -30], [-18.5, -48], [-14, -61], [0, -64], [14, -61], [18.5, -48], [17, -30], [0, -26.5]], armor,
      { rim: [[-17.5, -44], [-15, -58], [-7, -63]] });
    line(ctx, [[-17.6, -44], [0, -41.5], [17.6, -44]], shade(armor, 0.62), 1.7, 0.8); // plate seam
    line(ctx, [[-16.8, -35], [0, -32.8], [16.8, -35]], shade(armor, 0.62), 1.6, 0.7);
    if (knight) {
      form(ctx, [[-6, -63], [6, -63], [5, -30], [0, -27], [-5, -30]], '#f3ecd9', { hiA: 0.3 }); // tabard
      line(ctx, [[-5.6, -62], [-4.6, -31]], GOLD, 1.7); line(ctx, [[5.6, -62], [4.6, -31]], GOLD, 1.7);
      gem(ctx, 0, -50, 5.2, '#d64541');
      star(ctx, 0, -39, 3.4, GOLD);
    } else { // husk: dented chest, rust streaks, cracked emblem
      line(ctx, [[-9, -58], [-6, -46], [-8, -36]], 'rgba(70,38,22,0.75)', 2.2);
      line(ctx, [[10, -56], [7, -44]], 'rgba(70,38,22,0.6)', 1.8);
      ell(ctx, -8, -52, 3.4, 2.6, shade(armor, 0.66), { stroke: false, flat: true });
      gem(ctx, 0, -49, 4.4, '#5c3a2e');
    }
    form(ctx, [[-17.4, -33.5], [17.4, -33.5], [17, -27.5], [-17, -27.5]], knight ? '#7a4a2b' : '#3e2a1c', { hiA: 0.35 }); // belt
    form(ctx, [[-4.6, -34], [4.6, -34], [4.6, -27], [-4.6, -27]], GOLD); // buckle
    ell(ctx, 0, -30.5, 2, 1.7, GOLD_LO, { stroke: false, flat: true });
    pauldron(ctx, -19, -57, shade(armor, 0.94), knight ? GOLD : null);
    pauldron(ctx, 19, -57, armor, knight ? GOLD : null);
    if (away) backCape(ctx, knight ? '#b23a3a' : '#4a2c20', sway, { trim: knight ? GOLD : null });
    // sword arm + oversized blade (knight) / rusty cleaver (husk)
    limb(ctx, 20, -54, 30, -42, 9.5, shade(armor, 0.92));
    if (knight) {
      form(ctx, [[30, -44], [47, -80], [52, -86], [52.5, -72], [38, -38]], '#e8eff9', { hi: 1.06, sh: 0.8 }); // wide blade
      line(ctx, [[35, -46], [49, -79]], '#a9bcd6', 2); // fuller
      line(ctx, [[31.5, -45], [48, -81]], 'rgba(255,255,255,0.9)', 1.6); // edge glint
      form(ctx, [[21, -50], [36, -35], [40, -39.5], [25, -54.5]], GOLD); // crossguard
      gem(ctx, 30.5, -44.5, 3.2, '#d64541');
      limb(ctx, 27, -37, 33, -46, 5, '#7a4a2b'); // grip
      hand(ctx, 30, -42, skinC, 4.8);
    } else {
      limb(ctx, 30, -42, 40, -72, 5, '#6b4a2f'); // axe haft
      form(ctx, [[31, -86], [44, -86], [54, -80], [56, -68], [53, -55], [43, -50], [38, -58], [36, -68], [34, -78]], '#c8cfdb', { sh: 0.78 }); // big chipped axe head
      line(ctx, [[52, -78], [54.5, -67], [51, -56]], 'rgba(255,255,255,0.9)', 2); // cutting edge
      line(ctx, [[36, -80], [44, -66], [41, -56]], 'rgba(90,60,40,0.7)', 1.8); // crack
      hand(ctx, 30, -42, skin, 4.8);
      limb(ctx, -20, -54, -31, -40, 9.5, shade(armor, 0.85)); // tattered off-arm
      form(ctx, [[-36, -46], [-25, -47], [-27, -34], [-31, -39], [-34, -33]], '#8a6a4a'); // bandage wrap
      hand(ctx, -31, -38, skin, 4.4);
    }
    head(ctx, knight ? skinC : '#c9b896', knight ? '#7a4a2b' : '#3e2c20', away,
      knight ? { lock: 16 } : { lock: 14, eye: '#ffb03d' });
    if (knight) {
      // gold circlet helm band over the fringe + flowing layered plume
      form(ctx, [[-17.5, -90], [17.5, -90], [17, -82.5], [0, -80.5], [-17, -82.5]], '#a9c2e2');
      line(ctx, [[-17, -84], [0, -82.2], [17, -84]], GOLD, 2.2);
      gem(ctx, 0, -87, 3.6, '#d64541');
      for (let i = 0; i < 3; i++)
        form(ctx, [[-3 + i * 3.4, -92], [3 + i * 3.4, -92], [13 + i * 4.5, -108 + i * 3], [17 + i * 4.5, -100 + i * 3], [6 + i * 3.4, -88]], shade('#d64541', 1.06 - i * 0.13));
    } else {
      form(ctx, [[-17.5, -90], [17.5, -90], [17, -82], [0, -80], [-17, -82]], shade(armor, 0.9)); // rust helm band
      for (const sgn of [-1, 1]) // curved bone horns
        form(ctx, [[sgn * 13, -90], [sgn * 27, -103], [sgn * 30, -96], [sgn * 19, -84], [sgn * 14, -82]], '#e8dcc3');
      form(ctx, [[-5, -90], [5, -90], [0, -101]], shade(armor, 0.72)); // centre spike
      if (!away) line(ctx, [[-9, -72], [-5, -66]], 'rgba(90,50,30,0.8)', 1.6); // scar
    }
    if (knight) { // big heater shield, drawn last so it overlaps the body
      form(ctx, [[-38, -68], [-13, -68], [-14, -40], [-25.5, -24], [-37, -40]], '#2c5ea8',
        { rim: [[-37, -64], [-37.5, -44], [-33, -31]] });
      form(ctx, [[-34.5, -64.5], [-16.5, -64.5], [-17.5, -41], [-25.5, -29], [-33.5, -41]], '#3f7fd6', { hiA: 0.4 });
      line(ctx, [[-34.5, -64.5], [-16.5, -64.5], [-17.5, -41], [-25.5, -29], [-33.5, -41], [-34.5, -64.5]], GOLD, 2.2);
      star(ctx, -25.5, -50, 7.5, GOLD_HI);
      ell(ctx, -25.5, -50, 2.6, 2.6, '#d64541', { stroke: false, flat: true });
      ell(ctx, -31, -60, 4.6, 3, 'rgba(255,255,255,0.45)', { stroke: false, flat: true, rot: -0.5 });
    }
  } else if (unit.job === 'archer') {
    cape(ctx, '#2c6e46', sway, { trim: GOLD });
    boots(ctx, '#7a5230', { cuff: '#a87c4f' });
    form(ctx, [[-13, -12], [13, -12], [12, -30], [-12, -30]], '#8a6a44'); // leggings
    line(ctx, [[0, -28], [0, -14]], shade('#8a6a44', 0.65), 1.6, 0.8);
    // tunic: rounded, layered skirt flaps, cream undershirt, corset belt
    form(ctx, [[-16, -26], [-17.5, -46], [-13, -60], [0, -63], [13, -60], [17.5, -46], [16, -26], [8, -21], [0, -25], [-8, -21]], c,
      { rim: [[-16.5, -42], [-14, -57], [-7, -62]] });
    form(ctx, [[-7, -62], [7, -62], [0, -47]], '#f3ecd9'); // undershirt V
    line(ctx, [[-15.5, -30], [0, -27.5], [15.5, -30]], GOLD, 1.8, 0.9); // hem trim
    form(ctx, [[-16.6, -39], [16.6, -39], [16.2, -31.5], [-16.2, -31.5]], '#6b4a2f', { hiA: 0.35 }); // corset belt
    for (const dx of [-9, -4.5, 4.5, 9]) line(ctx, [[dx, -38.4], [dx, -32.2]], '#4a3220', 1.5, 0.8);
    form(ctx, [[-4.2, -39.4], [4.2, -39.4], [4.2, -31.2], [-4.2, -31.2]], GOLD);
    form(ctx, [[9, -31], [16.5, -31], [16, -22], [9.5, -22]], '#8a5a33'); // hip pouch
    ell(ctx, 12.8, -28.5, 1.7, 1.7, GOLD, { stroke: false, flat: true });
    if (away) backCape(ctx, '#2c6e46', sway, { trim: GOLD });
    // quiver on the back shoulder + fletched arrows
    form(ctx, [[-24, -66], [-12, -68], [-13.5, -40], [-23, -41]], '#8a5a33');
    line(ctx, [[-23.4, -58], [-13.6, -59.5]], GOLD, 2);
    for (const [dx, dy] of [[-20, -84], [-15.5, -87], [-11.5, -83]]) {
      limb(ctx, dx + 2, -66, dx, dy + 6, 2.4, '#e8dcc3');
      form(ctx, [[dx, dy], [dx + 4.5, dy + 7], [dx - 1, dy + 8.5]], '#d64541', { stroke: false, flat: true });
    }
    limb(ctx, -15, -54, -27, -42, 9, shade(c, 0.9)); // draw arm
    form(ctx, [[-31, -48], [-22, -49], [-23, -39], [-30, -38]], '#7a5230'); // arm guard
    hand(ctx, -27, -42, skinC, 4.4);
    limb(ctx, 15, -54, 28, -49, 9, c); // bow arm
    hand(ctx, 28, -49, skinC, 4.4);
    // oversized recurve bow + string + nocked arrow
    ctx.lineCap = 'round';
    for (const [w, col] of [[7.5, INK], [4.6, '#8a5a33']]) {
      ctx.beginPath();
      ctx.moveTo(40, -84); ctx.quadraticCurveTo(58, -66, 50, -52);
      ctx.quadraticCurveTo(58, -38, 40, -20);
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
    }
    line(ctx, [[42, -80], [50, -60], [51, -52]], shade('#8a5a33', 1.45), 1.8, 0.8); // bow highlight
    ell(ctx, 40, -84, 3, 3, GOLD); ell(ctx, 40, -20, 3, 3, GOLD); // gold bow tips
    limb(ctx, 40, -84, 40, -20, 1.4, '#f5f0dc'); // string
    limb(ctx, 14, -52, 52, -52, 2.8, '#e8dcc3'); // arrow shaft
    form(ctx, [[52, -57], [63, -52], [52, -47]], '#eef3fb'); // arrowhead
    form(ctx, [[14, -52], [21, -58.5], [22, -52], [21, -45.5]], a, { stroke: false, flat: true }); // fletching
    head(ctx, skinC, '#e0aa4e', away, { lock: 20 });
    // layered hood over the hair, pointed tip + leaf pin
    form(ctx, [[-19, -66], [-19, -86], [-9, -99], [6, -100], [16, -93], [19, -78], [15, -88], [6, -93], [-6, -93], [-14, -86], [-15.5, -74]], shade(c, 0.88),
      { rim: [[-18, -80], [-14, -94], [-5, -99]] });
    line(ctx, [[-14, -86], [-6, -92.5], [6, -92.5], [14.5, -87]], GOLD, 1.8, 0.9); // hood trim
    if (away) { line(ctx, [[-8, -97], [-9, -82]], shade(c, 0.58), 1.5, 0.7); line(ctx, [[3, -98], [4, -84]], shade(c, 0.58), 1.5, 0.7); line(ctx, [[-13, -94], [-14, -80]], shade(c, 1.28), 1.4, 0.55); }
    ell(ctx, 15.5, -74, 3.4, 2.2, '#7fd67f', { rot: 0.6 }); // leaf pin
    // flowing yellow scarf over one shoulder
    form(ctx, [[-13, -62], [10, -64], [14, -56], [2, -50], [-9, -54]], a);
    form(ctx, [[10, -60], [20 + sway, -48], [17 + sway, -34], [9, -44]], shade(a, 0.92));
    line(ctx, [[-11, -59], [0, -55], [11, -57.5]], shade(a, 0.7), 1.6, 0.8);
  }
  else if (unit.job === 'mage' || unit.job === 'acolyte') {
    const mage = unit.job === 'mage';
    cape(ctx, shade(c, 0.82), sway, { trim: mage ? GOLD : '#bfe8e2', long: true });
    // bell robe: wide layered hem, trim band, fold lines, motif dots
    form(ctx, [[-22, -1], [-20, -26], [-15, -56], [-7, -63], [7, -63], [15, -56], [20, -26], [22, -1], [12, -5], [0, -1.5], [-12, -5]], c,
      { rim: [[-19, -28], [-16, -52], [-9, -61]] });
    form(ctx, [[-21.4, -13], [21.4, -13], [22, -1], [12, -5], [0, -1.5], [-12, -5], [-22, -1]], shade(c, 0.8), { hiA: 0.25 }); // hem shadow layer
    line(ctx, [[-20.8, -13.5], [0, -10.5], [20.8, -13.5]], mage ? GOLD : '#bfe8e2', 2.4);
    for (const dx of [-13, 0, 13]) { // robe motifs
      if (mage) star(ctx, dx, -8, 3.1, GOLD_HI);
      else ell(ctx, dx, -8, 2.4, 3.1, 'rgba(191,232,226,0.9)', { stroke: false, flat: true });
    }
    shoeTips(ctx, mage ? '#6b4a2f' : '#2e4a4a');
    line(ctx, [[-9, -52], [-11, -30], [-13, -16]], shade(c, 0.62), 1.7, 0.75); // folds
    line(ctx, [[10, -52], [12, -30], [14, -16]], shade(c, 0.62), 1.7, 0.75);
    form(ctx, [[-15.5, -43], [15.5, -43], [16.5, -35.5], [-16.5, -35.5]], shade(c, 0.68), { hiA: 0.3 }); // sash
    gem(ctx, 0, -39.5, 4.2, mage ? '#ff8a3d' : '#7fe8dc');
    form(ctx, [[-14, -63], [14, -63], [9, -48], [0, -44], [-9, -48]], shade(c, 0.72)); // layered collar
    line(ctx, [[-12.5, -61], [0, -47], [12.5, -61]], mage ? GOLD : '#bfe8e2', 1.8, 0.9);
    if (mage) { // spell book chained at the hip
      form(ctx, [[-24, -36], [-13, -38], [-12.5, -24], [-23, -22]], '#7a3a3a');
      form(ctx, [[-22.5, -34.5], [-14.5, -36], [-14.2, -26], [-21.8, -24.5]], '#f3ecd9', { hiA: 0.3 });
      star(ctx, -18, -30.5, 3.4, GOLD);
    } else { // drowned fins + seaweed strands
      for (const sgn of [-1, 1]) {
        form(ctx, [[sgn * 16, -30], [sgn * 29, -44], [sgn * 27, -28], [sgn * 19, -20]], '#57b8a8');
        line(ctx, [[sgn * 18, -30], [sgn * 26, -38]], shade('#57b8a8', 0.65), 1.6, 0.8);
      }
    }
    if (away) backCape(ctx, shade(c, 0.86), sway, { trim: mage ? GOLD : '#bfe8e2', hem: -8 });
    // wide bell sleeves
    form(ctx, [[-14, -56], [-27, -46], [-30, -32], [-19, -30], [-13, -42]], shade(c, 0.92));
    hand(ctx, -25, -34, mage ? skinC : skin, 4.2);
    form(ctx, [[14, -56], [27, -48], [29, -34], [18, -32], [13, -44]], c);
    // tall staff: twisted shaft, gold claw cup, big glowing orb
    limb(ctx, 27, -4, 27, -82, 5, mage ? '#6b4a2f' : '#3e5a54');
    for (const y of [-22, -40, -58]) line(ctx, [[23.8, y], [27, y - 4], [30.2, y]], mage ? '#8a6a44' : '#57b8a8', 1.8, 0.9);
    hand(ctx, 27, -44, mage ? skinC : skin, 4.6);
    const glow = 0.8 + 0.2 * Math.sin(t / 300 + unit.id);
    ell(ctx, 27, -94, 15 * glow, 15 * glow, mage ? 'rgba(255,138,61,0.30)' : 'rgba(120,230,220,0.30)', { stroke: false, flat: true });
    for (const dx of [-7, 0, 7]) form(ctx, [[27 + dx - 2.4, -80], [27 + dx + 2.4, -80], [27 + dx * 0.7, -90]], GOLD); // claw prongs
    ell(ctx, 27, -95, 9, 9, mage ? '#ffb066' : '#a8ece4');
    ell(ctx, 23.8, -98.5, 3, 3, '#fff7e0', { stroke: false, flat: true });
    if (mage) star(ctx, 29.5, -92, 3.6, 'rgba(255,247,224,0.95)');
    else ell(ctx, 30, -91, 2.2, 3, 'rgba(255,255,255,0.8)', { stroke: false, flat: true });
    head(ctx, mage ? skinC : '#d8cfba', mage ? '#e8e0cc' : '#2e4a4a', away,
      mage ? { lock: 18 } : { lock: 16, eye: '#7fe8dc', noFace: !away });
    if (mage && !away) {
      // layered white beard over the collar
      form(ctx, [[-10, -70], [10, -70], [7, -52], [2, -44], [-2, -52], [-6, -45], [-8, -54]], '#efe8d6');
      for (const dx of [-5, 0, 5]) line(ctx, [[dx, -68], [dx * 0.7, -54]], '#c9bda0', 1.5, 0.8);
    }
    if (mage) {
      // tall bent wizard hat: wide brim, gold band, star pin, floppy tip
      form(ctx, [[-21, -88], [21, -88], [17, -81], [0, -79], [-17, -81]], shade(c, 0.8));
      form(ctx, [[-13, -87], [13, -87], [10, -108], [22, -118], [24, -109], [9, -104], [-5, -108]], c,
        { rim: [[-12, -90], [-8, -104], [-2, -108]] });
      form(ctx, [[-13.2, -87], [13.2, -87], [12.4, -93.5], [-12.4, -93.5]], a, { hiA: 0.35 });
      gem(ctx, 0, -90.5, 3.6, GOLD_HI);
      if (!away) { star(ctx, -7, -101, 3.8, GOLD_HI); star(ctx, 6, -99, 2.8, GOLD_HI); }
      else { line(ctx, [[-6, -94], [-3, -106]], shade(c, 0.6), 1.5, 0.7); line(ctx, [[5, -94], [7, -104]], shade(c, 0.6), 1.5, 0.7); line(ctx, [[-9, -95], [-7, -105]], shade(c, 1.3), 1.4, 0.55); }
      ell(ctx, 23, -113, 3.2, 3.2, GOLD); // tip bell
    } else {
      // deep sea hood + pale drowned mask with glowing eye holes
      form(ctx, [[-19, -62], [-19, -86], [-9, -99], [7, -99], [17, -91], [19, -70], [14, -84], [5, -90], [-7, -90], [-14, -82], [-15, -70]], shade(c, 0.74),
        { rim: [[-18, -80], [-14, -94], [-5, -98.5]] });
      line(ctx, [[-14, -82], [-6, -89.5], [6, -89.5], [13.5, -83.5]], '#bfe8e2', 1.8, 0.85);
      if (!away) {
        form(ctx, [[-11, -82], [11, -82], [9, -66], [0, -61], [-9, -66]], '#e6e2d2', { hiA: 0.35 }); // mask
        ell(ctx, -5.5, -75, 2.6, 3.4, '#173a3a', { stroke: false, flat: true });
        ell(ctx, 5.5, -75, 2.6, 3.4, '#173a3a', { stroke: false, flat: true });
        ell(ctx, -5.5, -75.5, 1.2, 1.7, '#7fe8dc', { stroke: false, flat: true });
        ell(ctx, 5.5, -75.5, 1.2, 1.7, '#7fe8dc', { stroke: false, flat: true });
        line(ctx, [[-3.5, -66.5], [0, -65], [3.5, -66.5]], 'rgba(60,80,80,0.8)', 1.5);
        line(ctx, [[8, -81], [6, -70]], 'rgba(90,110,110,0.65)', 1.4); // mask crack
      }
      for (const [dx, dy] of [[-16, -58], [16, -54], [-19, -44]]) // dripping droplets
        form(ctx, [[dx, dy - 4], [dx + 2.6, dy + 2], [dx, dy + 4.5], [dx - 2.6, dy + 2]], 'rgba(168,236,228,0.9)', { stroke: false, flat: true });
    }
  } else if (unit.job === 'cleric') {
    cape(ctx, '#e3d3a8', sway, { trim: GOLD, long: true });
    form(ctx, [[-21, -1], [-19, -26], [-14, -56], [-7, -63], [7, -63], [14, -56], [19, -26], [21, -1], [11, -5], [0, -1.5], [-11, -5]], '#f7f1de',
      { rim: [[-18, -28], [-15, -52], [-8, -61]] });
    form(ctx, [[-20.4, -13], [20.4, -13], [21, -1], [11, -5], [0, -1.5], [-11, -5], [-21, -1]], '#e8dcc0', { hiA: 0.25 });
    line(ctx, [[-19.8, -13.5], [0, -10.5], [19.8, -13.5]], GOLD, 2.4);
    for (const dx of [-12, 0, 12]) star(ctx, dx, -8, 3, GOLD);
    shoeTips(ctx, '#a87c4f');
    // gold stole down the front + sun medallion
    form(ctx, [[-11, -63], [-3.5, -63], [-4.5, -26], [-9, -24]], '#f2d67c');
    form(ctx, [[11, -63], [3.5, -63], [4.5, -26], [9, -24]], '#e9c45e');
    line(ctx, [[-7.5, -60], [-6.8, -28]], GOLD_LO, 1.5, 0.8);
    line(ctx, [[7.5, -60], [6.8, -28]], GOLD_LO, 1.5, 0.8);
    ell(ctx, 0, -52, 7, 7, GOLD);
    star(ctx, 0, -52, 5.4, GOLD_HI);
    ell(ctx, 0, -52, 2.2, 2.2, '#fff7e0', { stroke: false, flat: true });
    form(ctx, [[-14.5, -42], [14.5, -42], [15.5, -35], [-15.5, -35]], '#e9b949', { hiA: 0.35 }); // sash
    gem(ctx, 0, -38.5, 3.8, '#fff3c4');
    if (away) backCape(ctx, '#e3d3a8', sway, { trim: GOLD, hem: -8 });
    // wide sleeves; left hand raised with healing light
    form(ctx, [[-13, -56], [-27, -48], [-30, -34], [-19, -31], [-12, -43]], '#f3ecd9');
    ell(ctx, -26, -38, 10.5, 10.5, 'rgba(255,233,168,0.42)', { stroke: false, flat: true });
    hand(ctx, -26, -38, skinC, 4.4);
    star(ctx, -26, -38, 5, 'rgba(255,243,196,0.95)');
    form(ctx, [[13, -56], [26, -47], [28, -33], [17, -31], [12, -43]], '#efe6cf');
    // sun mace: gold shaft, big radiant head
    limb(ctx, 26, -40, 35, -64, 5, '#8a6a3b');
    hand(ctx, 26, -40, skinC, 4.6);
    for (let i = 0; i < 8; i++) { // sun rays
      const ang = (i / 8) * Math.PI * 2, x = 36 + Math.cos(ang) * 11.5, y = -74 + Math.sin(ang) * 11.5;
      form(ctx, [[36 + Math.cos(ang - 0.32) * 7, -74 + Math.sin(ang - 0.32) * 7], [x, y], [36 + Math.cos(ang + 0.32) * 7, -74 + Math.sin(ang + 0.32) * 7]], GOLD, { lw: 1.3 });
    }
    ell(ctx, 36, -74, 9.5, 9.5, '#f2d67c');
    ell(ctx, 32.8, -77.5, 3.4, 3.4, '#fff7e0', { stroke: false, flat: true });
    gem(ctx, 36, -74, 4, '#ff9d5c');
    head(ctx, skinC, '#8a5632', away, { lock: 30 }); // long wavy hair
    // gold circlet with centre gem + side drops
    form(ctx, [[-16.5, -93], [16.5, -93], [16, -86.5], [0, -84.5], [-16, -86.5]], GOLD);
    gem(ctx, 0, -89.5, 4, '#ff9d5c');
    for (const sgn of [-1, 1]) ell(ctx, sgn * 15.5, -83, 2.2, 3.2, GOLD_HI);
    if (!away) star(ctx, 0, -97.5, 3.6, GOLD_HI); // halo sparkle
  } else if (unit.job === 'boss') {
    cape(ctx, '#6e2434', sway, { trim: GOLD, long: true });
    // great layered robe
    form(ctx, [[-29, -1], [-26, -30], [-20, -64], [-9, -72], [9, -72], [20, -64], [26, -30], [29, -1], [15, -6], [0, -2], [-15, -6]], '#54402e',
      { rim: [[-25, -32], [-21, -60], [-12, -70]] });
    form(ctx, [[-28.2, -16], [28.2, -16], [29, -1], [15, -6], [0, -2], [-15, -6], [-29, -1]], '#42301f', { hiA: 0.22 });
    line(ctx, [[-27.4, -16.5], [0, -13], [27.4, -16.5]], GOLD, 2.6);
    for (const dx of [-17, 0, 17]) { // little bell motifs on the hem
      form(ctx, [[dx - 4, -6], [dx + 4, -6], [dx + 2.6, -12.5], [dx, -14.5], [dx - 2.6, -12.5]], GOLD, { lw: 1.2 });
      ell(ctx, dx, -4.6, 1.6, 1.4, GOLD_HI, { stroke: false, flat: true });
    }
    shoeTips(ctx, '#3e2c1c', 14);
    line(ctx, [[-12, -60], [-15, -34], [-17, -19]], 'rgba(30,20,12,0.7)', 2);
    line(ctx, [[13, -60], [16, -34], [18, -19]], 'rgba(30,20,12,0.7)', 2);
    // massive bronze breastplate, layered bands, bell emblem, chain
    form(ctx, [[-23, -58], [-24, -82], [-16, -95], [0, -98], [16, -95], [24, -82], [23, -58], [0, -54]], '#8a6f45',
      { rim: [[-23, -76], [-19, -92], [-9, -97]] });
    line(ctx, [[-23.6, -72], [0, -69], [23.6, -72]], shade('#8a6f45', 0.6), 2, 0.85);
    line(ctx, [[-22.8, -62], [0, -59.5], [22.8, -62]], GOLD, 2.2, 0.9);
    form(ctx, [[-8.5, -66], [8.5, -66], [6, -80], [0, -85], [-6, -80]], GOLD); // chest bell
    ell(ctx, 0, -63.5, 3, 2.5, GOLD_HI, { stroke: false, flat: true });
    line(ctx, [[-5, -74], [5, -74]], GOLD_LO, 1.8);
    for (let i = 0; i < 7; i++) ell(ctx, -18 + i * 6, -91 + Math.abs(i - 3) * -1.6, 3.8, 3.8, '#3c3f4a'); // chain links
    pauldron(ctx, -26, -90, '#96793f', GOLD);
    pauldron(ctx, 26, -90, '#a8895a', GOLD);
    if (away) backCape(ctx, '#6e2434', sway, { trim: GOLD_HI, top: -94, hem: -12, w: 25 });
    limb(ctx, -26, -86, -40, -64, 13, '#63502f'); // left gauntlet arm
    form(ctx, [[-47, -72], [-34, -73], [-33, -58], [-40, -54], [-46, -59]], '#7d6238'); // gauntlet
    line(ctx, [[-45, -66], [-35, -66.5]], GOLD, 1.8, 0.85);
    limb(ctx, 26, -86, 41, -70, 13, '#6e5636'); // hammer arm
    limb(ctx, 41, -38, 41, -104, 7, '#5a4632'); // haft
    for (const y of [-52, -88]) line(ctx, [[37.2, y], [41, y - 4], [44.8, y]], GOLD, 2.2);
    form(ctx, [[34, -78], [48, -78], [48, -62], [34, -62]], '#8a6f45'); // gripping gauntlet
    // huge bell-shaped hammer head
    form(ctx, [[24, -92], [58, -92], [54, -114], [46, -122], [36, -122], [28, -114]], '#b08d4f',
      { rim: [[27, -96], [30, -112], [36, -120]] });
    line(ctx, [[25.5, -100], [41, -97.5], [56.5, -100]], GOLD_LO, 2.4);
    line(ctx, [[28, -112], [41, -109.5], [54, -112]], 'rgba(90,64,32,0.65)', 2);
    gem(ctx, 41, -106, 4.6, '#ffd166');
    ell(ctx, 41, -125, 5, 4, '#8a6a3b'); // hammer crown loop
    // THE bell helm: huge bronze dome, bands, rivets, glowing slit eyes
    form(ctx, [[-23, -94], [-22, -118], [-14, -134], [0, -138], [14, -134], [22, -118], [23, -94], [12, -90], [0, -92], [-12, -90]], '#c09a58',
      { rim: [[-21.5, -108], [-18, -128], [-9, -136]] });
    form(ctx, [[-23.5, -100], [23.5, -100], [23, -91], [0, -88.5], [-23, -91]], '#8a6a3b'); // helm skirt band
    line(ctx, [[-22.8, -96], [0, -93.8], [22.8, -96]], GOLD, 2.2);
    line(ctx, [[-20.5, -116], [0, -113.5], [20.5, -116]], 'rgba(90,64,32,0.6)', 2.2); // dome band
    for (const dx of [-16, -8, 0, 8, 16]) ell(ctx, dx, -95.5, 1.9, 1.9, GOLD_HI, { stroke: false, flat: true }); // rivets
    line(ctx, [[12, -132], [15, -120], [13, -108]], 'rgba(90,64,32,0.65)', 1.8); // crack
    ell(ctx, 0, -141, 7, 5.4, '#8a6a3b'); // crown loop
    ell(ctx, 0, -141, 3.4, 2.4, '#2e2010', { stroke: false, flat: true });
    if (!away) {
      ell(ctx, -8.5, -109, 7.5, 4.6, 'rgba(255,209,102,0.35)', { stroke: false, flat: true }); // eye glow
      ell(ctx, 8.5, -109, 7.5, 4.6, 'rgba(255,209,102,0.35)', { stroke: false, flat: true });
      form(ctx, [[-13, -110.5], [-4, -110.5], [-5.5, -106.5], [-11.5, -106.5]], '#ffd166', { stroke: false, flat: true });
      form(ctx, [[13, -110.5], [4, -110.5], [5.5, -106.5], [11.5, -106.5]], '#ffd166', { stroke: false, flat: true });
      form(ctx, [[-9, -102.5], [9, -102.5], [6, -97.5], [-6, -97.5]], '#241708', { hiA: 0.15 }); // mouth grille
      for (const dx of [-5, 0, 5]) line(ctx, [[dx, -102], [dx * 0.8, -98.2]], GOLD_LO, 1.7);
    } else {
      line(ctx, [[0, -136], [0, -104]], 'rgba(90,64,32,0.55)', 3); // back seam
      star(ctx, 0, -118, 5, GOLD_HI);
    }
  }
  ctx.restore();
}

// Facing wedge: big bright chevron on the tile edge the unit faces,
// yellow (ally) / white (enemy) with a thick dark outline so it reads on
// cyan move outlines, red attack tiles and striped blast tiles alike.
export function drawFacingArrow(ctx, unit, sx, sy, scale) {
  const dirs = { N: [0.86, -0.5], S: [-0.86, 0.5], E: [0.86, 0.5], W: [-0.86, -0.5] };
  const [dx, dy] = dirs[unit.facing];
  const r = 40 * scale * (unit.job === 'boss' ? 1.35 : 1);
  const x = sx + dx * r, y = sy + dy * r * 0.62 + 5;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy * 0.62, dx));
  ctx.scale(scale, scale);
  form(ctx, [[20, 0], [-10, -13], [-4, 0], [-10, 13]],
    unit.side === 'party' ? '#ffd23d' : '#ffffff',
    { lw: 3.4, ink: 'rgba(16,10,24,0.95)', flat: true });
  // white-hot core stripe so the chevron pops even at thumbnail size
  line(ctx, [[13, 0], [-3, 0]], 'rgba(255,255,255,0.95)', 3.2);
  ctx.restore();
}

// Base disc under every board unit: dark ellipse + firm contact shadow +
// thin team ring (blue ally / red enemy) with a dark under-stroke, so the
// unit is anchored to its tile and its side reads at a glance.
const HERO_JOBS = new Set(['knight', 'archer', 'mage', 'cleric']);
function baseRx(unit) {
  return unit.job === 'boss' ? 54 : HERO_JOBS.has(unit.job) ? 39 : 35;
}
export function drawBaseDisc(ctx, unit, sx, sy, scale = 1) {
  const rx = baseRx(unit) * scale, ry = rx * 0.42, cy = sy + 6 * scale;
  // firm contact shadow, offset toward the light's opposite side
  ctx.save(); ctx.translate(sx + 4 * scale, cy + 3 * scale); ctx.scale(1, 0.42);
  const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx * 1.12);
  sg.addColorStop(0, 'rgba(5,3,12,0.74)');
  sg.addColorStop(0.62, 'rgba(5,3,12,0.52)');
  sg.addColorStop(1, 'rgba(5,3,12,0)');
  ctx.beginPath(); ctx.arc(0, 0, rx * 1.12, 0, 7); ctx.fillStyle = sg; ctx.fill();
  ctx.restore();
  // dark disc + darker core + thick ink outline anchoring the unit
  ctx.beginPath(); ctx.ellipse(sx, cy, rx, ry, 0, 0, 7);
  ctx.fillStyle = 'rgba(12,10,22,0.64)'; ctx.fill();
  ctx.strokeStyle = 'rgba(5,3,12,0.92)'; ctx.lineWidth = 3.2 * scale; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(sx, cy + 1, rx * 0.72, ry * 0.72, 0, 0, 7);
  ctx.fillStyle = 'rgba(6,4,14,0.5)'; ctx.fill();
  drawBaseRing(ctx, unit, sx, sy, scale, false);
}
function drawBaseRing(ctx, unit, sx, sy, scale, frontOnly) {
  const rx = baseRx(unit) * scale, ry = rx * 0.42, cy = sy + 6 * scale;
  const a0 = frontOnly ? 0 : 0, a1 = frontOnly ? Math.PI : Math.PI * 2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(sx, cy, rx, ry, 0, a0, a1);
  ctx.strokeStyle = 'rgba(10,6,18,0.92)'; ctx.lineWidth = 7.5 * scale; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(sx, cy, rx, ry, 0, a0, a1);
  ctx.strokeStyle = unit.side === 'party' ? '#57b6ff' : '#ff5a4a';
  ctx.lineWidth = 4 * scale; ctx.stroke();
}
// Front arc only, redrawn after the telegraph overlay so the team ring
// stays readable over striped blast tiles without crossing the sprite.
export function drawBaseRingFront(ctx, unit, sx, sy, scale = 1) {
  drawBaseRing(ctx, unit, sx, sy, scale, true);
}

// ---- Agnes sprite units (v5): original chibi sprites, white-bg cutouts in
// game/assets/<job>.png, heights normalized (boss 1.35x). Base pose is
// three-quarter front facing viewer-left = S/W facing; N/E (away) flips
// horizontally, darkens, and gets a cape panel behind the body so the back
// view reads as cape + helm/hood instead of a mirrored face. Until an image
// loads (or if it fails) the procedural painterly unit above is the fallback.
const SPRITE_JOBS = ['knight', 'archer', 'mage', 'cleric', 'husk', 'acolyte', 'boss'];
// display height in px at scale 1 (portrait/turn-order scale down from this)
const SPRITE_H = { knight: 106, archer: 102, mage: 114, cleric: 102, husk: 104, acolyte: 106, boss: 148 };
// body-centre anchor as a fraction of image width (weapons extend left, so
// the bbox centre sits left of the body); feet anchor = image bottom.
const SPRITE_AX = { knight: 0.56, archer: 0.52, mage: 0.58, cleric: 0.56, husk: 0.55, acolyte: 0.58, boss: 0.57 };
const CAPE_COLOR = { knight: '#b23a3a', archer: '#2c6e46', mage: '#5a3d96', cleric: '#e3d3a8', husk: '#4a2c20', acolyte: '#1f5a5a', boss: '#6e2434' };
const spriteImgs = {};   // job -> { img, back, settled }
for (const job of SPRITE_JOBS) {
  const entry = { img: new Image(), back: null, settled: false };
  entry.img.onload = () => {
    entry.settled = true;
    // pre-render the darkened back variant once (tint via source-atop)
    const darken = (src) => {
      const c = document.createElement('canvas');
      c.width = entry.img.naturalWidth; c.height = entry.img.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(src, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(26,18,48,0.42)';
      g.fillRect(0, 0, c.width, c.height);
      return c;
    };
    entry.back = darken(entry.img);
    if (job === 'archer') {
      // board-only bright variant: the green hood read muddy against the
      // canal, so lift brightness/saturation ~28% at render
      const c = document.createElement('canvas');
      c.width = entry.img.naturalWidth; c.height = entry.img.naturalHeight;
      const g = c.getContext('2d');
      g.filter = 'brightness(1.27) saturate(1.30)';
      g.drawImage(entry.img, 0, 0);
      entry.bright = c;
      entry.brightBack = darken(c);
    }
  };
  entry.img.onerror = () => { entry.settled = true; };
  entry.img.src = new URL(`../assets/${job}.png`, import.meta.url).href;
  spriteImgs[job] = entry;
}
export function spritesReady() {
  return SPRITE_JOBS.every((j) => spriteImgs[j].settled);
}

export function drawUnit(ctx, unit, sx, sy, scale, t, opts = {}) {
  // heroes stand ~18% taller on the board (enemies/boss unchanged);
  // portrait / turn-order / party list keep their fitted sizes
  if (opts.board && HERO_JOBS.has(unit.job)) scale *= 1.18;
  const entry = spriteImgs[unit.job];
  if (!entry || !entry.back) { // not loaded yet / failed: procedural fallback
    drawUnitRaw(ctx, unit, sx, sy, scale, t, opts);
    return;
  }
  const away = unit.facing === 'N' || unit.facing === 'E';
  const img = opts.board && unit.job === 'archer' && entry.bright
    ? (away ? entry.brightBack : entry.bright)
    : (away ? entry.back : entry.img);
  const h = (SPRITE_H[unit.job] ?? 104) * scale;
  const w = h * (img.width / img.height);
  const bob = opts.still ? 0 : Math.sin(t / 520 + unit.id * 1.7) * 1.25 * scale;
  const breath = opts.still ? 0 : Math.sin(t / 900 + unit.id * 2.6) * 0.013;
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  // soft contact shadow + AO core (same recipe as the procedural units)
  ctx.save(); ctx.translate(sx + 3.5 * scale, sy + 5 * scale); ctx.scale(1, 0.34);
  const sr = (unit.job === 'boss' ? 54 : 40) * scale;
  for (const [r, a0] of [[sr, 0.46], [sr * 0.65, 0.62]]) {
    const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
    sg.addColorStop(0, `rgba(8,5,16,${a0})`); sg.addColorStop(0.6, `rgba(8,5,16,${a0 * 0.55})`); sg.addColorStop(1, 'rgba(8,5,16,0)');
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = sg; ctx.fill();
  }
  ctx.restore();
  ctx.translate(sx, sy + bob);
  ctx.scale(away ? -1 : 1, 1 + breath);
  if (away) { // cape panel behind the body sells the back view
    const cw = w * 0.235, top = -h * 0.64; // narrower than the body: only hem/sides peek out
    const g = ctx.createLinearGradient(0, top, 0, 0);
    const cc = CAPE_COLOR[unit.job] || '#54402e';
    g.addColorStop(0, shade(cc, 1.05)); g.addColorStop(1, shade(cc, 0.62));
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(58,34,22,0.7)'; ctx.lineWidth = 1.4 * scale;
    ctx.beginPath();
    ctx.moveTo(-cw, top);
    ctx.quadraticCurveTo(-cw * 1.18, -h * 0.34, -cw * 0.92, -2);
    ctx.quadraticCurveTo(-cw * 0.4, 3 * scale, 0, -1);
    ctx.quadraticCurveTo(cw * 0.4, 3 * scale, cw * 0.92, -2);
    ctx.quadraticCurveTo(cw * 1.18, -h * 0.34, cw, top);
    ctx.quadraticCurveTo(0, top - h * 0.06, -cw, top);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,12,8,0.35)'; ctx.lineWidth = 1.6 * scale;
    for (const f of [-0.45, 0, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(cw * f, top + h * 0.05);
      ctx.quadraticCurveTo(cw * f * 1.25, -h * 0.34, cw * f * 1.35, -4);
      ctx.stroke();
    }
  }
  ctx.drawImage(img, -(SPRITE_AX[unit.job] ?? 0.55) * w, -h + 2 * scale, w, h);
  if (away) {
    // v7 back view: a folded cape panel over the torso front (shoulders to
    // hem, head/helm/hood untouched) so facing away reads as cape + back,
    // not a darkened mirror of the face. Narrower than the sprite so the
    // weapon/shield edges still peek out at the sides.
    const cw = w * 0.175, top = -h * 0.55;
    const cc = CAPE_COLOR[unit.job] || '#54402e';
    const g = ctx.createLinearGradient(-cw, top, cw, 0);
    g.addColorStop(0, shade(cc, 1.12)); g.addColorStop(0.5, shade(cc, 0.94)); g.addColorStop(1, shade(cc, 0.6));
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(46,30,20,0.8)'; ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    ctx.moveTo(-cw, top);
    ctx.quadraticCurveTo(-cw * 1.22, -h * 0.32, -cw * 1.05, -3 * scale);
    ctx.quadraticCurveTo(-cw * 0.45, 3.5 * scale, 0, -1 * scale);
    ctx.quadraticCurveTo(cw * 0.45, 3.5 * scale, cw * 1.05, -3 * scale);
    ctx.quadraticCurveTo(cw * 1.22, -h * 0.32, cw, top);
    ctx.quadraticCurveTo(0, top - h * 0.055, -cw, top);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // shoulder yoke shade + three fold valleys with highlight ridges
    ctx.fillStyle = 'rgba(20,12,24,0.22)';
    ctx.beginPath();
    ctx.moveTo(-cw, top); ctx.quadraticCurveTo(0, top - h * 0.055, cw, top);
    ctx.quadraticCurveTo(cw * 0.6, top + h * 0.09, 0, top + h * 0.11);
    ctx.quadraticCurveTo(-cw * 0.6, top + h * 0.09, -cw, top);
    ctx.closePath(); ctx.fill();
    for (const f of [-0.5, 0, 0.5]) {
      ctx.strokeStyle = 'rgba(18,10,20,0.45)'; ctx.lineWidth = 1.9 * scale; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cw * f, top + h * 0.06);
      ctx.quadraticCurveTo(cw * f * 1.3, -h * 0.3, cw * f * 1.45, -4 * scale); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,238,200,0.28)'; ctx.lineWidth = 1.3 * scale;
      ctx.beginPath(); ctx.moveTo(cw * f + 2.4 * scale, top + h * 0.07);
      ctx.quadraticCurveTo(cw * f * 1.3 + 2.4 * scale, -h * 0.3, cw * f * 1.45 + 2.4 * scale, -5 * scale); ctx.stroke();
    }
    // gold hem trim + centre clasp so the cape reads as garment, not blob
    ctx.strokeStyle = 'rgba(233,185,73,0.9)'; ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.moveTo(-cw * 1.02, -5 * scale);
    ctx.quadraticCurveTo(-cw * 0.45, 2.5 * scale, 0, -2 * scale);
    ctx.quadraticCurveTo(cw * 0.45, 2.5 * scale, cw * 1.02, -5 * scale);
    ctx.stroke();
    ell(ctx, 0, top + h * 0.045, 3.4 * scale, 3.4 * scale, GOLD, { stroke: false, flat: true });
  }
  ctx.restore();
}
