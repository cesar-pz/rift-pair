// Pixel art: palette, sprites (as character grids) and tile painters. Everything is drawn at 1x
// on 16 px tiles, then the canvas is scaled up with nearest-neighbour filtering.
export const S = 16; // pixels per tile on screen (world tile T=32 is drawn at half scale)

export const PAL = {
  ink: '#0d0b14', deep: '#171424', shadow: '#252235',
  steel0: '#33354a', steel1: '#4a4e66', steel2: '#6c7290', steel3: '#9aa1bb',
  panel0: '#9da3b6', panel1: '#c9cdd8', panel2: '#ecebe4',
  sodium: '#f2b54a', hazard: '#f2c230', red: '#e5484d', green: '#46d873',
  acid0: '#2a7f37', acid1: '#56c843', acid2: '#c8ff8a', fizz: '#9fd8ff',
  paper: '#e7dcc0', scrawl: '#6b5a48', grass0: '#3e7a39', grass1: '#6fb24a', grass2: '#a5d66a', dirt0: '#4f3628', dirt1: '#6c4a37',
};
export const PORTAL = [['#3cb8ff', '#2f6bf0', '#a073ff'], ['#ff9a2e', '#ff4f38', '#ffd342']];
export const ROBOT = [
  { c: '#3cb8ff', d: '#1d5aa8', e: '#c6eeff' },
  { c: '#ff9a2e', d: '#b8541a', e: '#ffe2b0' },
];

export const THEMES = {
  deep: { wall: '#1b1a2a', seam: '#121120', hi: '#24223a', pipe: '#2c2a42', pipeHi: '#403d5c', light: '#f2b54a' },
  mid: { wall: '#1b2130', seam: '#121722', hi: '#242c3e', pipe: '#283247', pipeHi: '#3b4862', light: '#f2b54a' },
  high: { wall: '#1f282c', seam: '#151c1f', hi: '#29353a', pipe: '#2b3a3f', pipeHi: '#41555b', light: '#d8f1ff' },
  surface: { sky: ['#27336e', '#34479a', '#5466b5', '#8b80c2', '#c98fb3', '#ee9f95', '#f8c28a', '#ffe0a3'] },
};

// ---------- sprite helpers ----------
const cache = new Map();
export function sprite(key, rows, colors, flip = false) {
  const id = key + (flip ? ':f' : '');
  if (cache.has(id)) return cache.get(id);
  const w = rows[0].length, h = rows.length, cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  rows.forEach((r, y) => { for (let x = 0; x < w; x++) { const ch = r[x]; if (ch === '.' || !colors[ch]) continue; c.fillStyle = colors[ch]; c.fillRect(flip ? w - 1 - x : x, y, 1, 1); } });
  cache.set(id, cv); return cv;
}

// Robot: 12x18 body + 12x4 legs
const BODY = [
'......k.....', '.....kek....', '...kkkkkkk..', '..kwwwwwwwk.', '..kwvvvvvwk.', '..kwvvveewk.', '..kwvvvvvwk.', '..kgwwwwwgk.', '...kkkkkkk..',
'.....ksk....', '...kkkkkkk..', '..kwwwwwwgk.', '..kwccccwgk.', '..kwcddcwgk.', '..kwccccwgk.', '..kwwwwwwgk.', '..kgggggggk.', '...kkkkkkk..'];
const BLINK = BODY.map((r, i) => i === 5 ? '..kwvvvvvwk.' : r);
const LEGS = {
  stand: ['...ksk.ksk..', '...ksk.ksk..', '..kddk.kddk.', '..kkkk.kkkk.'],
  runA: ['...ksk.ksk..', '..ksk...ksk.', '.kddk...kddk', '.kkkk...kkkk'],
  runB: ['....kssk....', '....kssk....', '...kdddk....', '...kkkkk....'],
  jump: ['...ksk.ksk..', '..kddk.kddk.', '..kkkk.kkkk.', '............'],
};
function robotColors(id) {
  const r = ROBOT[id];
  return { k: PAL.ink, w: PAL.panel2, g: PAL.panel0, s: PAL.steel1, v: '#141225', e: r.e, c: r.c, d: r.d };
}
export const robotBody = (id, blink, flip) => sprite(`rb${id}${blink ? 'b' : ''}`, blink ? BLINK : BODY, robotColors(id), flip);
export const robotLegs = (id, pose, flip) => sprite(`rl${id}${pose}`, LEGS[pose], robotColors(id), flip);

const CUBE = ['.kkkkkkkkkk.', 'kyyllllllyyk', 'kyllllllllyk', 'kllssssssllk', 'kllsddddsllk', 'kllsdmmdsllk', 'kllsdmmdsllk', 'kllsddddsllk', 'kllssssssllk', 'kyllllllllyk', 'kyyssssssyyk', '.kkkkkkkkkk.'];
export const cubeSprite = () => sprite('cube', CUBE, { k: PAL.ink, y: PAL.hazard, l: PAL.steel3, s: PAL.steel2, d: PAL.steel0, m: '#ff6fa3' });
const NOTE = ['..r...', '.kkkkk', '.kpppk', '.kiipk', '.kpppk', '.kpiik', '.kkkkk'];
export const noteSprite = () => sprite('note', NOTE, { k: '#3a3026', p: PAL.paper, i: PAL.scrawl, r: PAL.red });

// ---------- small drawing helpers ----------
export function hash(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function px(c, x, y, col, w = 1, h = 1) { c.fillStyle = col; c.fillRect(x, y, w, h); }
// ordered dither: level 1..3 = 25/50/75% coverage
export function dither(c, x0, y0, w, h, col, level) {
  c.fillStyle = col;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const a = (x & 1) + 2 * (y & 1); // 0..3 Bayer-ish
    const on = level >= 3 ? a !== 3 : level === 2 ? (a === 0 || a === 3) : a === 0;
    if (on) c.fillRect(x, y, 1, 1);
  }
}
export function line(c, x0, y0, x1, y1, col, step = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; c.fillStyle = col;
  for (let i = 0; i <= n; i += step) { const t = n ? i / n : 0; c.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1); }
}

// ---------- static tiles ----------
// solid(dx,dy) tells whether the neighbour is solid, so edges facing air get an outline and highlight.
export function paintTile(c, ch, tx, ty, solid) {
  const x = tx * S, y = ty * S, r = hash(tx, ty);
  const air = { u: !solid(0, -1), d: !solid(0, 1), l: !solid(-1, 0), r: !solid(1, 0) };
  if (ch === '#' || ch === '1' || ch === '2') {
    const base = ch === '#' ? PAL.panel1 : ch === '1' ? '#bfe0ff' : '#ffd9b0';
    const dark = ch === '#' ? PAL.panel0 : ch === '1' ? '#6fa6dc' : '#d99a5f';
    const lite = ch === '#' ? PAL.panel2 : ch === '1' ? '#e6f4ff' : '#fff0de';
    px(c, x, y, base, S, S);
    px(c, x, y, lite, S, 1); px(c, x, y, lite, 1, S);
    px(c, x, y + S - 1, dark, S, 1); px(c, x + S - 1, y, dark, 1, S);
    if (ch !== '#') { // coloured chevrons mark single-colour panels
      const m = ch === '1' ? PORTAL[0][0] : PORTAL[1][0];
      for (let i = 0; i < 3; i++) { px(c, x + 5 + i, y + 6 + i, m); px(c, x + 10 - i, y + 6 + i, m); }
    } else if (r < 0.18) { px(c, x + 4, y + 9, dark, 3, 1); px(c, x + 6, y + 10, dark, 2, 1); }
    else if (r < 0.3) { px(c, x + 3, y + 3, dark); px(c, x + 12, y + 3, dark); px(c, x + 3, y + 12, dark); px(c, x + 12, y + 12, dark); }
  } else if (ch === 'X') {
    px(c, x, y, PAL.steel1, S, S);
    px(c, x + 2, y + 2, PAL.steel0, 12, 1); px(c, x + 2, y + 13, PAL.steel0, 12, 1); px(c, x + 2, y + 2, PAL.steel0, 1, 12); px(c, x + 13, y + 2, PAL.steel0, 1, 12);
    px(c, x + 3, y + 3, PAL.steel2, 10, 1);
    for (const [a, b] of [[1, 1], [14, 1], [1, 14], [14, 14]]) { px(c, x + a, y + b, PAL.steel3); }
    if (r < 0.25) for (let i = 0; i < 4; i++) px(c, x + 5 + i * 2, y + 6 + (i & 1), PAL.steel0);
  } else if (ch === 'G') {
    px(c, x, y, PAL.dirt0, S, S);
    for (let i = 0; i < 6; i++) px(c, x + Math.floor(hash(tx, ty, i) * 15), y + 4 + Math.floor(hash(tx, ty, i + 9) * 11), PAL.dirt1);
    if (air.u) {
      px(c, x, y, PAL.grass1, S, 4); px(c, x, y + 4, PAL.grass0, S, 1);
      for (let i = 0; i < S; i++) { const h = Math.floor(hash(tx * 16 + i, ty, 3) * 3); if (h) px(c, x + i, y - h, i % 3 ? PAL.grass1 : PAL.grass2, 1, h); }
    }
  }
  // outline toward open space
  if (ch !== 'G' || !air.u) {
    if (air.u) px(c, x, y, PAL.ink, S, 1);
    if (air.d) px(c, x, y + S - 1, PAL.ink, S, 1);
    if (air.l) px(c, x, y, PAL.ink, 1, S);
    if (air.r) px(c, x + S - 1, y, PAL.ink, 1, S);
  }
}

// ---------- backdrop ----------
export function paintBackdrop(c, g, themeName) {
  const th = THEMES[themeName] || THEMES.deep, W = g.W * S, H = g.H * S;
  const solid = (x, y) => { const ch = (x < 0 || y < 0 || x >= g.W || y >= g.H) ? 'X' : g.grid[y][x]; return '#X12G'.includes(ch); };
  if (th.sky) { paintSky(c, g, th); return; }
  px(c, 0, 0, th.wall, W, H);
  // large wall panels: 2x2 tiles each
  for (let ty = 0; ty < g.H; ty += 2) for (let tx = 0; tx < g.W; tx += 2) {
    const x = tx * S, y = ty * S;
    px(c, x, y, th.seam, S * 2, 1); px(c, x, y, th.seam, 1, S * 2);
    px(c, x + 1, y + 1, th.hi, S * 2 - 1, 1);
    const r = hash(tx, ty, 7);
    if (r < 0.12) { // vent grille
      px(c, x + 8, y + 9, th.seam, 16, 12);
      for (let i = 0; i < 5; i++) px(c, x + 9, y + 10 + i * 2, th.hi, 14, 1);
    } else if (r < 0.2) { // stencilled hazard strip
      for (let i = 0; i < 12; i++) if ((i >> 1) % 2 === 0) px(c, x + 10 + i, y + 22, '#3a3424', 1, 3);
    }
  }
  // vertical pipes behind everything
  for (let i = 0; i < 2; i++) {
    const tx = 3 + Math.floor(hash(g.W, g.H, i + 11) * (g.W - 6)), x = tx * S + 5;
    px(c, x, 0, th.pipe, 5, H); px(c, x + 1, 0, th.pipeHi, 1, H); px(c, x + 4, 0, th.seam, 1, H);
    for (let y = 12; y < H; y += 48) { px(c, x - 1, y, th.pipeHi, 7, 2); px(c, x - 1, y + 2, th.seam, 7, 1); }
  }
  // ambient occlusion under and beside solid tiles
  for (let ty = 0; ty < g.H; ty++) for (let tx = 0; tx < g.W; tx++) {
    if (solid(tx, ty)) continue;
    const x = tx * S, y = ty * S;
    if (solid(tx, ty - 1)) { dither(c, x, y, S, 2, '#00000088', 3); dither(c, x, y + 2, S, 2, '#00000066', 1); }
    if (solid(tx - 1, ty)) dither(c, x, y, 2, S, '#00000066', 2);
    if (solid(tx + 1, ty)) dither(c, x + S - 2, y, 2, S, '#00000066', 2);
  }
  // hanging lamps with a dithered light cone
  let lastLamp = -9;
  for (let tx = 1; tx < g.W - 1; tx++) for (let ty = 1; ty < g.H - 3; ty++) {
    if (!solid(tx, ty - 1) || solid(tx, ty) || tx - lastLamp < 4 || hash(tx, ty, 21) > 0.32) continue;
    lastLamp = tx; const x = tx * S + 8, y = ty * S;
    px(c, x, y, PAL.steel1, 1, 3); px(c, x - 3, y + 3, PAL.steel1, 7, 2); px(c, x - 2, y + 5, th.light, 5, 1);
    for (let k = 0; k < 40; k++) { const w = 2 + Math.floor(k * 0.45); dither(c, x - w, y + 6 + k, w * 2 + 1, 1, th.light + '22', k < 16 ? 2 : 1); }
  }
}
function paintSky(c, g, th) {
  const W = g.W * S, H = g.H * S, bands = th.sky, groundY = groundLine(g) * S, bh = groundY / bands.length;
  for (let i = 0; i < bands.length; i++) {
    const y = Math.floor(i * bh); px(c, 0, y, bands[i], W, Math.ceil(bh) + 1);
    if (i + 1 < bands.length) { const y2 = Math.floor((i + 1) * bh); dither(c, 0, y2 - 3, W, 2, bands[i + 1], 1); dither(c, 0, y2 - 1, W, 1, bands[i + 1], 2); }
  }
  px(c, 0, groundY, bands[bands.length - 1], W, H - groundY);
  // sun low on the horizon
  const sx = Math.floor(W * 0.8), sy = groundY - 22;
  for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) {
    const d = Math.hypot(x, y);
    if (d < 11) px(c, sx + x, sy + y, '#fff4cf'); else if (d < 13) px(c, sx + x, sy + y, '#ffe3a0'); else if (d < 16 && (x + y) % 2 === 0) px(c, sx + x, sy + y, '#ffd28c');
  }
  // clouds
  for (let i = 0; i < 5; i++) {
    const cx = Math.floor(hash(i, 3, 5) * W), cy = 18 + Math.floor(hash(i, 7, 5) * groundY * 0.45), w = 18 + Math.floor(hash(i, 9, 5) * 26);
    for (let k = 0; k < 4; k++) { const ww = w - k * 6; if (ww > 0) px(c, cx - ww / 2 + k * 2, cy - k * 2, k ? '#f6d9cf' : '#dcaab0', ww, 3); }
  }
  // the city, far away
  for (let x = 0; x < W; x += 6) {
    const h = 4 + Math.floor(hash(x, 1, 8) * 14) + (x > W * 0.4 && x < W * 0.7 ? 8 : 0);
    px(c, x, groundY - h, '#7d6f9e', 5, h);
    if (hash(x, 2, 8) < 0.5) px(c, x + 2, groundY - h + 3, '#ffe9a8');
  }
  // rolling hills in front
  for (let x = 0; x < W; x++) { const h = 6 + Math.round(4 * Math.sin(x * 0.035) + 3 * Math.sin(x * 0.011 + 1)); px(c, x, groundY - h, '#5c5a8c', 1, h); }
  // anything with a roof over it is indoors: dark wall, not sky
  const solid = (x, y) => '#X12'.includes(g.grid[y][x]);
  for (let tx = 0; tx < g.W; tx++) {
    let roof = false;
    for (let ty = 0; ty < g.H; ty++) {
      if (solid(tx, ty)) { roof = true; continue; }
      if (!roof || g.grid[ty][tx] === 'G') continue;
      const x = tx * S, y = ty * S;
      px(c, x, y, '#1d2230', S, S); px(c, x, y + S - 1, '#151923', S, 1);
      if (ty > 0 && solid(tx, ty - 1)) dither(c, x, y, S, 3, '#00000099', 2);
    }
  }
}
export function groundLine(g) {
  for (let y = 0; y < g.H; y++) if (g.grid[y].some(ch => ch === 'G')) return y;
  return g.H;
}
