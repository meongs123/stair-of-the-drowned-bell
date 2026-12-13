// art.js — layered multi-part canvas units. Every job reads by silhouette:
// shield and plume, hood and bow, tall hat and staff, white robe and mace,
// and the Warden wears the bell itself.
const INK = '#191220';

function poly(ctx, pts, fill, stroke = true) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function ell(ctx, x, y, rx, ry, fill, stroke = true) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke(); }
}
function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + 3.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function unitScale(unit) {
  return unit.job === 'boss' ? 1.08 : 1.08;
}

export function drawUnit(ctx, unit, sx, sy, scale, t, opts = {}) {
  const s = scale * unitScale(unit);
  const flip = (unit.facing === 'N' || unit.facing === 'E') ? 1 : -1;
  const away = unit.facing === 'N' || unit.facing === 'E';
  const bob = opts.still ? 0 : Math.sin(t / 420 + unit.id * 1.7) * 1.6;
  const c = unit.color, a = unit.accent;
  ctx.save();
  ctx.translate(sx, sy);
  // ground shadow
  ell(ctx, 0, 2, 26 * s, 9 * s, 'rgba(10,6,18,0.42)', false);
  ctx.scale(flip * s, s);
  ctx.translate(0, bob);
  const skin = unit.side === 'party' ? '#f0c297' : '#c9b8a6';

  if (unit.job === 'knight' || unit.job === 'husk') {
    const armor = unit.job === 'knight' ? c : '#9a5a40';
    const trim = unit.job === 'knight' ? '#cfe3ff' : '#5c3a2e';
    poly(ctx, [[-13, -6], [-4, -6], [-5, -30], [-14, -30]], shade(armor, 0.55)); // legs
    poly(ctx, [[4, -6], [13, -6], [14, -30], [5, -30]], shade(armor, 0.7));
    poly(ctx, [[-16, -28], [16, -28], [13, -58], [-13, -58]], armor); // cuirass
    poly(ctx, [[-16, -28], [0, -28], [0, -58], [-13, -58]], shade(armor, 1.18));
    poly(ctx, [[-16, -38], [16, -38], [15, -44], [-15, -44]], trim, false); // belt band
    ell(ctx, -17, -56, 9, 8, shade(armor, 0.8)); // pauldrons
    ell(ctx, 17, -56, 9, 8, shade(armor, 0.95));
    limb(ctx, 17, -54, 27, -38, 8, shade(armor, 0.85)); // sword arm
    limb(ctx, 27, -38, 40, -58, 4.5, '#e8eef7'); // blade
    poly(ctx, [[23, -42], [31, -34], [27, -30], [19, -38]], a); // guard
    if (unit.job === 'knight') {
      poly(ctx, [[-30, -62], [-12, -62], [-13, -34], [-21, -24], [-29, -34]], '#2c5ea8'); // shield
      poly(ctx, [[-26, -58], [-16, -58], [-17, -38], [-21, -31], [-25, -38]], a);
      ell(ctx, -21, -48, 4.5, 4.5, '#ffe9a8');
    } else {
      limb(ctx, -17, -54, -28, -40, 8, shade(armor, 0.8));
      limb(ctx, -28, -40, -38, -56, 4, '#7a4a2b'); // axe haft
      poly(ctx, [[-46, -66], [-30, -62], [-32, -48], [-44, -50]], '#cfd6e2'); // axe head
    }
    ell(ctx, 0, -68, 11, 12, skin); // head
    poly(ctx, [[-12, -72], [12, -72], [10, -84], [-10, -84]], shade(armor, 1.1)); // helm
    poly(ctx, [[-12, -72], [12, -72], [12, -66], [-12, -66]], shade(armor, 0.75));
    if (!away) { ell(ctx, -4, -68, 1.8, 2.4, INK, false); ell(ctx, 4, -68, 1.8, 2.4, INK, false); }
    if (unit.job === 'knight') {
      poly(ctx, [[-3, -84], [3, -84], [10, -98], [2, -100], [-8, -94]], a); // plume
    } else {
      poly(ctx, [[-11, -80], [-22, -90], [-12, -70]], '#e8dcc3'); // horns
      poly(ctx, [[11, -80], [22, -90], [12, -70]], '#e8dcc3');
    }
  } else if (unit.job === 'archer') {
    poly(ctx, [[-11, -4], [-3, -4], [-4, -30], [-12, -30]], '#5a4632');
    poly(ctx, [[3, -4], [11, -4], [12, -30], [4, -30]], '#6b543c');
    poly(ctx, [[-14, -28], [14, -28], [11, -56], [-11, -56]], c); // tunic
    poly(ctx, [[-14, -28], [14, -28], [13, -36], [-13, -36]], shade(c, 0.7));
    poly(ctx, [[-11, -56], [11, -56], [0, -40]], a); // chest strap V
    limb(ctx, -12, -52, -24, -40, 7, shade(c, 0.85));
    limb(ctx, 12, -52, 24, -44, 7, shade(c, 0.95));
    ctx.beginPath(); // bow
    ctx.arc(30, -48, 24, -1.25, 1.25);
    ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
    ctx.beginPath();
    ctx.arc(30, -48, 24, -1.25, 1.25);
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3.4; ctx.stroke();
    limb(ctx, 37.5, -70, 37.5, -26, 1.4, '#f5f0dc');
    limb(ctx, 14, -48, 40, -48, 2.4, '#e8dcc3'); // nocked arrow
    poly(ctx, [[40, -52], [48, -48], [40, -44]], '#cfd6e2');
    poly(ctx, [[-18, -60], [-8, -62], [-10, -40], [-19, -42]], '#7a4a2b'); // quiver
    limb(ctx, -15, -62, -18, -74, 2, '#e8dcc3');
    limb(ctx, -11, -62, -12, -75, 2, '#e8dcc3');
    ell(ctx, 0, -66, 10.5, 11.5, skin);
    poly(ctx, [[-13, -62], [-9, -82], [4, -88], [13, -76], [12, -60], [6, -68], [-6, -68]], shade(c, 0.8)); // hood
    if (!away) { ell(ctx, -3.5, -66, 1.7, 2.3, INK, false); ell(ctx, 3.5, -66, 1.7, 2.3, INK, false); }
  } else if (unit.job === 'mage' || unit.job === 'acolyte') {
    const robe = c;
    poly(ctx, [[-19, -2], [19, -2], [12, -56], [-12, -56]], robe); // robe
    poly(ctx, [[-19, -2], [0, -2], [0, -56], [-12, -56]], shade(robe, 1.16));
    poly(ctx, [[-16, -14], [16, -14], [15, -20], [-15, -20]], a, false); // hem band
    poly(ctx, [[-12, -56], [12, -56], [0, -38]], shade(robe, 0.72)); // collar
    limb(ctx, 12, -52, 24, -42, 7, shade(robe, 0.9));
    limb(ctx, 24, -10, 24, -78, 4, '#6b4a2f'); // staff
    const glow = 0.75 + 0.25 * Math.sin(t / 300 + unit.id);
    ell(ctx, 24, -84, 9 * glow + 3, 9 * glow + 3, unit.job === 'mage' ? 'rgba(255,138,61,0.35)' : 'rgba(120,230,220,0.35)', false);
    ell(ctx, 24, -84, 6.5, 6.5, unit.job === 'mage' ? '#ffb066' : '#a8ece4');
    limb(ctx, -12, -52, -22, -38, 7, shade(robe, 0.82));
    ell(ctx, 0, -66, 10.5, 11.5, skin);
    if (unit.job === 'mage') {
      poly(ctx, [[-17, -74], [17, -74], [12, -68], [-12, -68]], shade(robe, 0.78)); // hat brim
      poly(ctx, [[-11, -74], [11, -74], [4, -104], [-6, -100]], robe); // tall hat
      poly(ctx, [[-11, -74], [11, -74], [10, -80], [-10, -80]], a);
      if (!away) { ell(ctx, -3.5, -66, 1.7, 2.3, INK, false); ell(ctx, 3.5, -66, 1.7, 2.3, INK, false); }
      poly(ctx, [[-5, -58], [5, -58], [0, -44]], '#e8e3d3'); // beard
    } else {
      poly(ctx, [[-13, -60], [-10, -84], [8, -88], [14, -72], [11, -58], [5, -68], [-6, -68]], shade(robe, 0.75));
      if (!away) { ell(ctx, -3.5, -66, 1.9, 2.5, '#a8ece4', false); ell(ctx, 3.5, -66, 1.9, 2.5, '#a8ece4', false); }
    }
  } else if (unit.job === 'cleric') {
    poly(ctx, [[-18, -2], [18, -2], [12, -56], [-12, -56]], c); // white robe
    poly(ctx, [[-18, -2], [0, -2], [0, -56], [-12, -56]], '#fffaf0');
    poly(ctx, [[-15, -16], [15, -16], [14, -23], [-14, -23]], a, false);
    poly(ctx, [[-12, -56], [12, -56], [8, -34], [-8, -34]], '#f7e8bd'); // stole
    ell(ctx, 0, -46, 5, 5, a); // sun medallion
    limb(ctx, 12, -52, 24, -40, 7, '#efe6cf');
    limb(ctx, 24, -40, 30, -60, 4, '#8a6a3b'); // mace haft
    ell(ctx, 31, -66, 8, 8, '#d9b84f');
    ell(ctx, 31, -66, 3.5, 3.5, '#fff3c4', false);
    limb(ctx, -12, -52, -23, -40, 7, '#e6dcc2');
    ell(ctx, -24, -38, 6, 6, 'rgba(255,233,168,0.55)', false); // healing light in hand
    ell(ctx, 0, -66, 10.5, 11.5, skin);
    poly(ctx, [[-12, -70], [-8, -86], [8, -86], [12, -70], [6, -76], [-6, -76]], '#7a4a2b'); // hair
    poly(ctx, [[-11, -76], [11, -76], [11, -71], [-11, -71]], a); // circlet
    ell(ctx, 0, -73.5, 2.6, 2.6, '#fff3c4', false);
    if (!away) { ell(ctx, -3.5, -66, 1.7, 2.3, INK, false); ell(ctx, 3.5, -66, 1.7, 2.3, INK, false); }
  } else if (unit.job === 'boss') {
    poly(ctx, [[-26, -4], [26, -4], [18, -64], [-18, -64]], '#4a3428'); // great cape-robe
    poly(ctx, [[-26, -4], [0, -4], [0, -64], [-18, -64]], '#5d4232');
    poly(ctx, [[-22, -18], [22, -18], [20, -27], [-20, -27]], a, false);
    poly(ctx, [[-20, -62], [20, -62], [16, -92], [-16, -92]], '#6e5636'); // breastplate
    poly(ctx, [[-20, -62], [0, -62], [0, -92], [-16, -92]], '#856a42');
    ell(ctx, 0, -78, 8, 8, a); // bell emblem
    ell(ctx, -21, -90, 11, 10, '#7d6238'); // pauldrons
    ell(ctx, 21, -90, 11, 10, '#8f7244');
    limb(ctx, 21, -88, 36, -70, 11, '#6e5636'); // hammer arm
    limb(ctx, 36, -46, 36, -104, 6, '#5a4632');
    poly(ctx, [[22, -116], [50, -116], [50, -94], [22, -94]], '#a8895a'); // hammer head
    poly(ctx, [[22, -116], [50, -116], [50, -108], [22, -108]], '#c9a86a');
    limb(ctx, -21, -88, -34, -66, 11, '#63502f');
    // chains across the chest
    for (let i = 0; i < 5; i++) ell(ctx, -14 + i * 7, -88 + (i % 2) * 5, 3.4, 3.4, '#3c3f4a');
    // the bell helm
    poly(ctx, [[-19, -96], [19, -96], [15, -128], [6, -138], [-6, -138], [-15, -128]], '#b08d4f');
    poly(ctx, [[-19, -96], [0, -96], [0, -138], [-6, -138], [-15, -128]], '#c9a86a');
    poly(ctx, [[-20, -100], [20, -100], [20, -93], [-20, -93]], '#8a6a3b');
    ell(ctx, 0, -141, 6, 5, '#8a6a3b'); // crown loop
    if (!away) {
      ell(ctx, -7, -112, 3.2, 2.2, '#ffd166', false); // glowing eye slit
      ell(ctx, 7, -112, 3.2, 2.2, '#ffd166', false);
      poly(ctx, [[-9, -102], [9, -102], [5, -97], [-5, -97]], '#2c1e14', false);
    } else {
      poly(ctx, [[-3, -132], [3, -132], [3, -104], [-3, -104]], '#8a6a3b', false);
    }
  }
  ctx.restore();
}

export function drawFacingArrow(ctx, unit, sx, sy, scale) {
  const dirs = { N: [0.86, -0.5], S: [-0.86, 0.5], E: [0.86, 0.5], W: [-0.86, -0.5] };
  const [dx, dy] = dirs[unit.facing];
  const r = 34 * scale * (unit.job === 'boss' ? 1.4 : 1);
  const x = sx + dx * r, y = sy + dy * r * 0.62 + 4;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy * 0.62, dx));
  poly(ctx, [[15, 0], [-8, -10], [-3, 0], [-8, 10]], unit.side === 'party' ? '#ffe9a8' : '#ff8a76');
  ctx.restore();
}
