// art.js — chibi layered canvas units, FFT-diorama proportions: big head,
// short layered body, oversized readable weapon, dark outline, contact
// shadow. Every job reads by silhouette + colour; the Warden is a giant
// in a bell helm. 100% original procedural art.
const INK = '#17101f';

function poly(ctx, pts, fill, stroke = true, lw = 2.7) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function ell(ctx, x, y, rx, ry, fill, stroke = true) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = INK; ctx.lineWidth = 2.7; ctx.stroke(); }
}
function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = INK; ctx.lineWidth = w + 3.6; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}
// big chibi head: face, hair cap with fringe, eyes (or hair back when away)
function head(ctx, skin, hair, away, opts = {}) {
  ell(ctx, 0, -72, 16.5, 15.5, skin); // face
  if (away) {
    // back of head: hair mass covering the whole skull
    poly(ctx, [[-16, -66], [-17, -84], [-8, -93], [6, -94], [15, -86], [16, -64], [9, -58], [4, -66], [-3, -58], [-9, -66]], hair);
    poly(ctx, [[-16, -66], [-17, -84], [-8, -93], [-2, -94], [-3, -62], [-9, -66]], shade(hair.startsWith('#') ? hair : '#7a4a2b', 1.18), false);
  } else {
    // side hair locks
    poly(ctx, [[-17, -84], [-11, -88], [-12, -60], [-18, -56]], hair);
    poly(ctx, [[17, -84], [11, -88], [12, -60], [18, -56]], hair);
    // fringe with points
    poly(ctx, [[-16, -80], [-13, -92], [-4, -96], [7, -95], [15, -88], [16, -79], [9, -84], [4, -78], [-2, -85], [-8, -78], [-13, -84]], hair);
    poly(ctx, [[-13, -90], [-4, -95], [3, -94], [-3, -86], [-10, -85]], shade(hair.startsWith('#') ? hair : '#7a4a2b', 1.25), false);
    // eyes + brows + mouth + blush
    ell(ctx, -6, -71, 2.1, 3.1, opts.eye || INK, false);
    ell(ctx, 6, -71, 2.1, 3.1, opts.eye || INK, false);
    ell(ctx, -6.7, -72.2, 0.8, 1.1, '#fff', false);
    ell(ctx, 5.3, -72.2, 0.8, 1.1, '#fff', false);
    ctx.strokeStyle = 'rgba(90,50,30,0.8)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2.5, -63); ctx.quadraticCurveTo(0, -61.6, 2.5, -63); ctx.stroke();
    ell(ctx, -11, -65, 3.4, 2, 'rgba(244,140,120,0.4)', false);
    ell(ctx, 11, -65, 3.4, 2, 'rgba(244,140,120,0.4)', false);
  }
}
function boots(ctx, color) {
  poly(ctx, [[-15, -2], [-3, -2], [-4, -16], [-14, -16]], shade(color, 0.8));
  poly(ctx, [[3, -2], [15, -2], [14, -16], [4, -16]], color);
  poly(ctx, [[-16, -2], [-2, -2], [-2, -7], [-16, -7]], shade(color, 0.55), false);
  poly(ctx, [[2, -2], [16, -2], [16, -7], [2, -7]], shade(color, 0.65), false);
}
function cape(ctx, color, sway) {
  poly(ctx, [[-14, -56], [14, -56], [20 + sway, -8], [8, -14], [0, -7], [-9, -14], [-20 + sway, -8]], shade(color, 0.72));
  poly(ctx, [[-14, -56], [0, -56], [-2, -10], [-9, -14], [-20 + sway, -8]], shade(color, 0.88), false);
}

export function unitScale(unit) {
  return unit.job === 'boss' ? 1.24 : 1.12;
}

export function drawUnit(ctx, unit, sx, sy, scale, t, opts = {}) {
  const s = scale * unitScale(unit);
  const flip = (unit.facing === 'N' || unit.facing === 'E') ? 1 : -1;
  const away = unit.facing === 'N' || unit.facing === 'E';
  const bob = opts.still ? 0 : Math.sin(t / 420 + unit.id * 1.7) * 1.7;
  const sway = opts.still ? 0 : Math.sin(t / 640 + unit.id * 2.1) * 2.4;
  const c = unit.color, a = unit.accent;
  ctx.save();
  ctx.translate(sx, sy);
  ell(ctx, 0, 3, 30 * s, 10.5 * s, 'rgba(8,5,16,0.45)', false); // contact shadow
  ell(ctx, 0, 3, 19 * s, 6.5 * s, 'rgba(8,5,16,0.35)', false);
  ctx.scale(flip * s, s);
  ctx.translate(0, bob);
  const skin = unit.side === 'party' ? '#f2c79b' : '#cfc0ab';

  if (unit.job === 'knight' || unit.job === 'husk') {
    const knight = unit.job === 'knight';
    const armor = knight ? '#7d9cc4' : '#9a5a40';
    const cloth = knight ? c : '#6e3b2a';
    cape(ctx, knight ? '#a83232' : '#4a2c20', sway);
    boots(ctx, knight ? '#4a5a74' : '#4c3423');
    poly(ctx, [[-14, -14], [14, -14], [13, -30], [-13, -30]], shade(cloth, 0.85)); // faulds/skirt
    poly(ctx, [[-14, -14], [0, -14], [0, -30], [-13, -30]], shade(cloth, 1.05), false);
    poly(ctx, [[-17, -28], [17, -28], [15, -58], [-15, -58]], armor); // cuirass
    poly(ctx, [[-17, -28], [0, -28], [0, -58], [-15, -58]], shade(armor, 1.22), false);
    poly(ctx, [[-15, -58], [15, -58], [14, -50], [-14, -50]], shade(armor, 0.78), false); // chest shadow
    poly(ctx, [[-17, -36], [17, -36], [16.5, -42], [-16.5, -42]], knight ? '#8a5a33' : '#3e2a1c', false); // belt
    ell(ctx, 0, -39, 4, 3.4, a); // buckle
    if (knight) { // tabard stripe + emblem
      poly(ctx, [[-5, -58], [5, -58], [4, -28], [-4, -28]], '#e8e3d3', false);
      poly(ctx, [[0, -55], [3.4, -49], [0, -43], [-3.4, -49]], a, false);
    }
    ell(ctx, -18, -56, 10, 9, shade(armor, 0.88)); // pauldrons
    ell(ctx, 18, -56, 10, 9, shade(armor, 1.02));
    ell(ctx, -19, -59, 5, 3.6, shade(armor, 1.3), false);
    ell(ctx, 17, -59, 5, 3.6, shade(armor, 1.35), false);
    limb(ctx, 18, -54, 29, -40, 9, shade(armor, 0.9)); // sword arm
    ell(ctx, 29, -40, 4.6, 4.6, skin); // hand
    limb(ctx, 29, -40, 44, -72, 5.5, '#eef3fb'); // blade
    limb(ctx, 32, -47, 44, -72, 1.8, '#aebfd6');
    poly(ctx, [[22, -46], [33, -36], [29, -31], [18, -41]], a); // crossguard
    if (knight) { // big heater shield
      poly(ctx, [[-36, -66], [-14, -66], [-15, -36], [-25, -22], [-35, -36]], '#2c5ea8');
      poly(ctx, [[-36, -66], [-25, -66], [-25, -22], [-35, -36]], '#3f7fd6', false);
      poly(ctx, [[-32, -62], [-18, -62], [-19, -38], [-25, -28], [-31, -38]], a, false);
      ell(ctx, -25, -50, 5, 5, '#ffe9a8');
      poly(ctx, [[-25, -58], [-22.6, -50], [-25, -42], [-27.4, -50]], '#fff3c4', false);
    } else { // husk axe + tattered arm
      limb(ctx, -18, -54, -30, -40, 9, shade(armor, 0.82));
      ell(ctx, -30, -40, 4.4, 4.4, skin);
      limb(ctx, -30, -40, -42, -68, 4.6, '#6b4a2f');
      poly(ctx, [[-54, -78], [-34, -72], [-36, -54], [-52, -56]], '#cfd6e2');
      poly(ctx, [[-54, -78], [-44, -75], [-45, -57], [-52, -56]], '#eef3fb', false);
    }
    head(ctx, skin, knight ? '#6b4a2f' : '#3e2c20', away, knight ? {} : { eye: '#ffb03d' });
    // helm band + crest / horns
    poly(ctx, [[-17, -84], [17, -84], [16, -76], [-16, -76]], shade(armor, 1.05));
    poly(ctx, [[-17, -84], [0, -84], [0, -76], [-16, -76]], shade(armor, 1.3), false);
    if (knight) {
      poly(ctx, [[-4, -84], [4, -84], [14, -104], [4, -107], [-9, -99]], a); // plume
      poly(ctx, [[-2, -85], [3, -85], [9, -100], [2, -101]], shade(a, 1.25), false);
    } else {
      poly(ctx, [[-15, -84], [-30, -98], [-13, -72]], '#e8dcc3');
      poly(ctx, [[15, -84], [30, -98], [13, -72]], '#e8dcc3');
      poly(ctx, [[-6, -84], [6, -84], [0, -96]], shade(armor, 0.7));
    }
  } else if (unit.job === 'archer') {
    cape(ctx, '#2c6e46', sway);
    boots(ctx, '#6b4a2f');
    poly(ctx, [[-14, -14], [14, -14], [12, -32], [-12, -32]], '#7a5c3a'); // leggings skirt
    poly(ctx, [[-16, -30], [16, -30], [14, -58], [-14, -58]], c); // tunic
    poly(ctx, [[-16, -30], [0, -30], [0, -58], [-14, -58]], shade(c, 1.2), false);
    poly(ctx, [[-16, -38], [16, -38], [15.5, -44], [-15.5, -44]], '#5a4632', false);
    ell(ctx, 0, -41, 3.6, 3, a, false);
    poly(ctx, [[-14, -58], [14, -58], [0, -44]], a); // scarf V
    poly(ctx, [[-14, -58], [0, -58], [0, -44]], shade(a, 1.18), false);
    poly(ctx, [[-22, -64], [-11, -66], [-13, -38], [-23, -40]], '#8a5a33'); // quiver
    limb(ctx, -19, -64, -23, -80, 2.4, '#e8dcc3');
    limb(ctx, -14, -65, -15, -82, 2.4, '#e8dcc3');
    poly(ctx, [[-23, -84], [-19, -78], [-26, -77]], '#cfd6e2', false);
    limb(ctx, -14, -54, -26, -42, 8.5, shade(c, 0.9));
    ell(ctx, -26, -42, 4.2, 4.2, skin);
    limb(ctx, 14, -54, 27, -48, 8.5, shade(c, 1.0));
    ell(ctx, 27, -48, 4.2, 4.2, skin);
    ctx.beginPath(); ctx.arc(34, -52, 27, -1.3, 1.3); // bow
    ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(34, -52, 27, -1.3, 1.3);
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 4; ctx.stroke();
    limb(ctx, 41, -78, 41, -26, 1.5, '#f5f0dc'); // string
    limb(ctx, 12, -52, 44, -52, 2.6, '#e8dcc3'); // arrow
    poly(ctx, [[44, -56.5], [54, -52], [44, -47.5]], '#eef3fb');
    poly(ctx, [[12, -52], [18, -57], [18, -47]], a, false);
    head(ctx, skin, '#d9a441', away);
    // hood over hair
    poly(ctx, [[-18, -70], [-17, -88], [-6, -97], [8, -96], [17, -86], [17, -72], [12, -82], [4, -88], [-7, -88], [-13, -80]], shade(c, 0.85));
    poly(ctx, [[-17, -88], [-6, -97], [2, -96], [-6, -87], [-13, -82]], shade(c, 1.12), false);
    poly(ctx, [[8, -96], [20, -104], [15, -90]], shade(c, 0.75)); // hood tip
  } else if (unit.job === 'mage' || unit.job === 'acolyte') {
    const mage = unit.job === 'mage';
    cape(ctx, shade(c, 0.8), sway);
    poly(ctx, [[-21, -2], [21, -2], [14, -58], [-14, -58]], c); // robe
    poly(ctx, [[-21, -2], [0, -2], [0, -58], [-14, -58]], shade(c, 1.18), false);
    poly(ctx, [[-19, -12], [19, -12], [17.5, -20], [-17.5, -20]], a, false); // hem band
    poly(ctx, [[-15, -40], [15, -40], [14, -46], [-14, -46]], shade(c, 0.7), false); // sash
    ell(ctx, 0, -43, 3.8, 3.2, a, false);
    poly(ctx, [[-14, -58], [14, -58], [0, -40]], shade(c, 0.68)); // collar
    poly(ctx, [[-14, -58], [0, -58], [0, -40]], shade(c, 0.85), false);
    if (!mage) { // drowned fins / seaweed trim
      poly(ctx, [[-20, -24], [-27, -38], [-15, -34]], '#57b8a8');
      poly(ctx, [[20, -24], [27, -38], [15, -34]], '#57b8a8');
    }
    limb(ctx, -14, -54, -26, -40, 8.5, shade(c, 0.88));
    ell(ctx, -26, -40, 4.2, 4.2, skin);
    limb(ctx, 14, -54, 27, -44, 8.5, shade(c, 0.98));
    limb(ctx, 27, -6, 27, -84, 4.6, '#6b4a2f'); // staff
    ell(ctx, 27, -44, 4.4, 4.4, skin);
    const glow = 0.78 + 0.22 * Math.sin(t / 300 + unit.id);
    ell(ctx, 27, -92, 13 * glow, 13 * glow, mage ? 'rgba(255,138,61,0.32)' : 'rgba(120,230,220,0.32)', false);
    ell(ctx, 27, -92, 7.5, 7.5, mage ? '#ffb066' : '#a8ece4');
    ell(ctx, 24.5, -95, 2.6, 2.6, '#fff7e0', false);
    poly(ctx, [[20, -84], [34, -84], [30, -78], [24, -78]], '#8a6a3b'); // orb cup
    head(ctx, skin, mage ? '#e8e3d3' : '#2e4a4a', away, mage ? {} : { eye: '#7fe8dc' });
    if (mage) {
      poly(ctx, [[-7, -60], [7, -60], [0, -42]], '#e8e3d3'); // beard
      poly(ctx, [[-20, -82], [20, -82], [15, -75], [-15, -75]], shade(c, 0.75)); // hat brim
      poly(ctx, [[-13, -82], [13, -82], [10, -104], [20, -112], [4, -110], [-6, -104]], c); // bent tall hat
      poly(ctx, [[-13, -82], [0, -82], [-2, -106], [-6, -104]], shade(c, 1.2), false);
      poly(ctx, [[-13, -82], [13, -82], [12, -88], [-12, -88]], a, false);
      ell(ctx, 0, -85, 3, 2.6, '#ffe9a8', false);
    } else {
      poly(ctx, [[-18, -66], [-17, -88], [-5, -97], [10, -95], [18, -84], [17, -64], [11, -80], [3, -87], [-8, -86], [-13, -76]], shade(c, 0.72));
      poly(ctx, [[-17, -88], [-5, -97], [3, -95], [-5, -85], [-12, -79]], shade(c, 0.95), false);
      if (!away) poly(ctx, [[-8, -62], [8, -62], [5, -54], [-5, -54]], '#bfe8e2', false); // pale mask
    }
  } else if (unit.job === 'cleric') {
    cape(ctx, '#d9c9a0', sway);
    poly(ctx, [[-20, -2], [20, -2], [14, -58], [-14, -58]], c); // white robe
    poly(ctx, [[-20, -2], [0, -2], [0, -58], [-14, -58]], '#fffaf0', false);
    poly(ctx, [[-18, -12], [18, -12], [16.5, -20], [-16.5, -20]], a, false);
    poly(ctx, [[-13, -58], [13, -58], [9, -32], [-9, -32]], '#f7e8bd'); // stole
    poly(ctx, [[-13, -58], [0, -58], [0, -32], [-9, -32]], '#fff3d6', false);
    ell(ctx, 0, -47, 6, 6, a); // sun medallion
    poly(ctx, [[0, -55], [2.2, -47], [0, -39], [-2.2, -47]], '#fff3c4', false);
    poly(ctx, [[-8, -47], [8, -47], [8, -44.8], [-8, -44.8]], '#fff3c4', false);
    limb(ctx, -14, -54, -27, -42, 8.5, '#efe6cf');
    ell(ctx, -27, -42, 4.2, 4.2, skin);
    ell(ctx, -27, -42, 9, 9, 'rgba(255,233,168,0.4)', false); // healing light
    limb(ctx, 14, -54, 27, -42, 8.5, '#f5eedd');
    limb(ctx, 27, -42, 34, -66, 4.6, '#8a6a3b'); // mace
    ell(ctx, 27, -42, 4.4, 4.4, skin);
    ell(ctx, 35, -72, 9.5, 9.5, '#d9b84f');
    ell(ctx, 32, -75, 3.6, 3.6, '#fff3c4', false);
    poly(ctx, [[35, -86], [38, -72], [35, -58], [32, -72]], '#f2d67c', false);
    head(ctx, skin, '#7a4a2b', away);
    poly(ctx, [[-16, -88], [16, -88], [16, -82], [-16, -82]], a); // circlet
    ell(ctx, 0, -85, 3.2, 3.2, '#fff3c4', false);
    poly(ctx, [[-18, -70], [-14, -72], [-15, -46], [-19, -44]], '#7a4a2b'); // long hair sides
    poly(ctx, [[18, -70], [14, -72], [15, -46], [19, -44]], '#7a4a2b');
  } else if (unit.job === 'boss') {
    cape(ctx, '#5e2430', sway);
    poly(ctx, [[-28, -2], [28, -2], [20, -62], [-20, -62]], '#4a3428'); // great robe
    poly(ctx, [[-28, -2], [0, -2], [0, -62], [-20, -62]], '#5d4232', false);
    poly(ctx, [[-25, -14], [25, -14], [23, -24], [-23, -24]], a, false);
    poly(ctx, [[-22, -60], [22, -60], [18, -90], [-18, -90]], '#6e5636'); // breastplate
    poly(ctx, [[-22, -60], [0, -60], [0, -90], [-18, -90]], '#8a6f45', false);
    poly(ctx, [[-18, -90], [18, -90], [17, -82], [-17, -82]], '#54402a', false);
    // bell emblem on chest
    poly(ctx, [[-7, -66], [7, -66], [5, -78], [0, -82], [-5, -78]], a);
    ell(ctx, 0, -64, 2.6, 2.2, '#fff3c4', false);
    for (let i = 0; i < 6; i++) ell(ctx, -16 + i * 6.4, -86 + (i % 2) * 4.5, 3.6, 3.6, '#3c3f4a'); // chain
    ell(ctx, -23, -88, 12, 10.5, '#7d6238'); // pauldrons
    ell(ctx, 23, -88, 12, 10.5, '#96793f');
    ell(ctx, -24, -92, 6, 4, '#b08d4f', false);
    ell(ctx, 22, -92, 6, 4, '#c9a86a', false);
    limb(ctx, -23, -86, -38, -64, 12, '#63502f');
    ell(ctx, -38, -64, 5.4, 5.4, '#cfc0ab');
    limb(ctx, 23, -86, 39, -68, 12, '#6e5636'); // hammer arm
    limb(ctx, 39, -40, 39, -100, 6.5, '#5a4632');
    ell(ctx, 39, -68, 5.6, 5.6, '#cfc0ab');
    poly(ctx, [[23, -112], [55, -112], [55, -88], [23, -88]], '#a8895a'); // hammer head
    poly(ctx, [[23, -112], [55, -112], [55, -102], [23, -102]], '#c9a86a', false);
    poly(ctx, [[23, -96], [55, -96], [55, -88], [23, -88]], '#7d6238', false);
    ell(ctx, 39, -100, 4, 4, a, false);
    // the bell helm — huge, bronze, glowing slit eyes
    poly(ctx, [[-21, -90], [21, -90], [16, -122], [7, -132], [-7, -132], [-16, -122]], '#b08d4f');
    poly(ctx, [[-21, -90], [0, -90], [0, -132], [-7, -132], [-16, -122]], '#cda967', false);
    poly(ctx, [[-22, -95], [22, -95], [22, -87], [-22, -87]], '#8a6a3b');
    poly(ctx, [[-19, -108], [19, -108], [18, -103], [-18, -103]], 'rgba(90,64,32,0.55)', false);
    ell(ctx, 0, -135, 6.5, 5, '#8a6a3b'); // crown loop
    ell(ctx, 0, -135, 3, 2.2, '#3a2a18', false);
    if (!away) {
      ell(ctx, -8, -106, 3.8, 2.4, '#ffd166', false);
      ell(ctx, 8, -106, 3.8, 2.4, '#ffd166', false);
      poly(ctx, [[-10, -97], [10, -97], [6, -91], [-6, -91]], '#241708', false);
    } else {
      poly(ctx, [[-3.5, -128], [3.5, -128], [3.5, -98], [-3.5, -98]], '#8a6a3b', false);
    }
  }
  ctx.restore();
}

export function drawFacingArrow(ctx, unit, sx, sy, scale) {
  const dirs = { N: [0.86, -0.5], S: [-0.86, 0.5], E: [0.86, 0.5], W: [-0.86, -0.5] };
  const [dx, dy] = dirs[unit.facing];
  const r = 38 * scale * (unit.job === 'boss' ? 1.35 : 1);
  const x = sx + dx * r, y = sy + dy * r * 0.62 + 5;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy * 0.62, dx));
  poly(ctx, [[17, 0], [-9, -11], [-3.5, 0], [-9, 11]], unit.side === 'party' ? '#ffe9a8' : '#ff8a76');
  ctx.restore();
}
