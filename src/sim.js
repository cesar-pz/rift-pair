// The game simulation: level parsing, portals, physics, hazards. No DOM here, so it runs in Node tests.
import { T, G, MAXV, RUN, GACC, AACC, JUMP, PLEN, MINOUT, PW, PH, CS, CLEARHOLD, MODES } from './config.js';

const emit = (g, type, data = {}) => g.events.push({ type, ...data });

function makePlayer(id, sp) {
  return { id, x: sp.x, y: sp.y, w: PW, h: PH, vx: 0, vy: 0, onGround: false, cool: 0, f: 1, elev: 0.35, sel: 0, hold: -1,
    coyote: 0, jbuf: 0, jumping: false, spawn: sp, flash: 0, inExit: false, clr: 0, cleared: false, runT: 0, landT: 0 };
}
function makeCube(sp) { return { x: sp.x, y: sp.y, w: CS, h: CS, vx: 0, vy: 0, cool: 0, held: -1, spawn: sp, flash: 0, onGround: false }; }

export function createGame(level) {
  const rows = level.map, H = rows.length, W = Math.max(...rows.map(r => r.length));
  const g = { level, mode: level.mode, W, H, grid: [], buttons: [], exits: [], cubes: [], players: null,
    portals: [[null, null, null], [null, null, null]], stamp: 0, doorsOpen: true, state: 'play', time: 0, events: [] };
  const sp = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      let c = rows[y][x] || '.';
      if (c === 'a' || c === 'b') { sp[c === 'a' ? 0 : 1] = { x: x * T + T / 2, y: (y + 1) * T - PH / 2 - 0.02 }; c = '.'; }
      else if (c === 'c') { g.cubes.push(makeCube({ x: x * T + T / 2, y: (y + 1) * T - CS / 2 - 0.02 })); c = '.'; }
      else if (c === 'B') g.buttons.push({ x, y, on: false });
      else if (c === 'E') g.exits.push({ x, y });
      row.push(c);
    }
    g.grid.push(row);
  }
  const fallback = i => ({ x: (2 + i) * T + T / 2, y: 2 * T - PH / 2 });
  g.players = [makePlayer(0, sp[0] || fallback(0)), makePlayer(1, sp[1] || fallback(1))];
  g.doorsOpen = g.buttons.length === 0;
  return g;
}

export function setMode(g, mode) {
  g.mode = mode; g.portals = [[null, null, null], [null, null, null]];
  g.players.forEach(p => { p.sel = 0; });
}

// ---------- grid ----------
export const cell = (g, x, y) => (x < 0 || y < 0 || x >= g.W || y >= g.H) ? 'X' : g.grid[y][x];
export function solidAt(g, x, y) {
  const c = cell(g, x, y);
  return c === '#' || c === 'X' || c === '1' || c === '2' || c === 'G' || (c === 'D' && !g.doorsOpen);
}
export function portalable(g, x, y, p) { const c = cell(g, x, y); return c === '#' || (c === '1' && p === 0) || (c === '2' && p === 1); }
function cellsOf(b) {
  return [Math.floor((b.x - b.w / 2) / T), Math.floor((b.x + b.w / 2 - 0.01) / T), Math.floor((b.y - b.h / 2) / T), Math.floor((b.y + b.h / 2 - 0.01) / T)];
}
export function overlapsSolid(g, x, y, w, h) {
  const [x0, x1, y0, y1] = cellsOf({ x, y, w, h });
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) if (solidAt(g, cx, cy)) return true;
  return false;
}

// ---------- portals ----------
// Entering portal (o,k) exits from the most recently placed other portal in its network.
export function exitFor(g, o, k) {
  for (const net of MODES[g.mode].nets) {
    if (!net.some(([a, b]) => a === o && b === k)) continue;
    let best = null;
    for (const [a, b] of net) { if (a === o && b === k) continue; const q = g.portals[a][b]; if (q && (!best || q.stamp > best.stamp)) best = q; }
    return best;
  }
  return null;
}
export function raycast(g, x0, y0, dx, dy) {
  let cx = Math.floor(x0 / T), cy = Math.floor(y0 / T);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, tdx = Math.abs(T / dx), tdy = Math.abs(T / dy);
  let tmx = dx > 0 ? ((cx + 1) * T - x0) / dx : dx < 0 ? (cx * T - x0) / dx : Infinity;
  let tmy = dy > 0 ? ((cy + 1) * T - y0) / dy : dy < 0 ? (cy * T - y0) / dy : Infinity;
  for (let i = 0; i < 160; i++) {
    let t, side;
    if (tmx < tmy) { cx += sx; t = tmx; tmx += tdx; side = 0; } else { cy += sy; t = tmy; tmy += tdy; side = 1; }
    if (solidAt(g, cx, cy)) return { cx, cy, x: x0 + dx * t, y: y0 + dy * t, nx: side === 0 ? -sx : 0, ny: side === 1 ? -sy : 0 };
  }
  return null;
}
// A portal covers two tiles of one face. Floors/ceilings need two clear cells in front, walls one.
export function placement(g, p, hit, slot) {
  if (!hit || !portalable(g, hit.cx, hit.cy, p)) return null;
  const { cx, cy, nx, ny } = hit, floorish = ny !== 0, depth = floorish ? 2 : 1;
  const frac = floorish ? (hit.x - cx * T) / T : (hit.y - cy * T) / T, base = floorish ? cx : cy;
  for (const s of frac < 0.5 ? [base - 1, base] : [base, base - 1]) {
    let ok = true;
    for (const t of [s, s + 1]) {
      const tx = floorish ? t : cx, ty = floorish ? cy : t;
      if (!portalable(g, tx, ty, p)) { ok = false; break; }
      for (let d = 1; d <= depth; d++) if (solidAt(g, tx + nx * d, ty + ny * d)) { ok = false; break; }
      if (!ok) break;
    }
    if (!ok) continue;
    const pl = floorish ? { x: (s + 1) * T, y: ny < 0 ? cy * T : (cy + 1) * T, nx, ny } : { x: nx < 0 ? cx * T : (cx + 1) * T, y: (s + 1) * T, nx, ny };
    let clash = false;
    for (let o = 0; o < 2; o++) for (let k = 0; k < 3; k++) {
      const q = g.portals[o][k];
      if (!q || (o === p && k === slot)) continue;
      if (q.nx === pl.nx && q.ny === pl.ny && (floorish ? q.y === pl.y && Math.abs(q.x - pl.x) < PLEN : q.x === pl.x && Math.abs(q.y - pl.y) < PLEN)) clash = true;
    }
    if (!clash) return pl;
  }
  return null;
}
export const aimAngle = p => p.f > 0 ? -p.elev : Math.PI + p.elev;
export const gunOrigin = p => ({ x: p.x, y: p.y - 6 });
export function aimInfo(g, p) {
  const a = aimAngle(p), o = gunOrigin(p), hit = raycast(g, o.x, o.y, Math.cos(a), Math.sin(a));
  return { hit, ok: !!placement(g, p.id, hit, p.sel) };
}
export function fire(g, p) {
  const n = MODES[g.mode].slots[p.id]; if (!n) return;
  const a = aimAngle(p), dx = Math.cos(a), dy = Math.sin(a), o = gunOrigin(p);
  const hit = raycast(g, o.x, o.y, dx, dy);
  emit(g, 'shot', { o: p.id, k: p.sel, x0: o.x, y0: o.y, x1: hit ? hit.x : o.x + dx * 1400, y1: hit ? hit.y : o.y + dy * 1400 });
  const pl = placement(g, p.id, hit, p.sel);
  if (!pl) { if (hit) emit(g, 'miss', { x: hit.x, y: hit.y }); return; }
  g.portals[p.id][p.sel] = { ...pl, o: p.id, k: p.sel, stamp: ++g.stamp, born: g.time };
  emit(g, 'portal', { o: p.id, k: p.sel, x: pl.x, y: pl.y });
  p.sel = (p.sel + 1) % n;
}
function teleport(g, b, A, B) {
  const ang = Math.atan2(B.ny, B.nx) - Math.atan2(-A.ny, -A.nx), c = Math.round(Math.cos(ang)), s = Math.round(Math.sin(ang));
  // same-facing pairs reflect instead of rotating, so walking or falling keeps its sideways direction
  let vx = c === -1 ? (B.nx ? -b.vx : b.vx) : b.vx * c - b.vy * s, vy = c === -1 ? (B.ny ? -b.vy : b.vy) : b.vx * s + b.vy * c;
  const vn = vx * B.nx + vy * B.ny; if (vn < MINOUT) { vx += B.nx * (MINOUT - vn); vy += B.ny * (MINOUT - vn); }
  const sp = Math.hypot(vx, vy); if (sp > MAXV) { vx *= MAXV / sp; vy *= MAXV / sp; }
  const ext = Math.abs(B.nx) * b.w / 2 + Math.abs(B.ny) * b.h / 2;
  b.x = B.x + B.nx * (ext + 0.5); b.y = B.y + B.ny * (ext + 0.5); b.vx = vx; b.vy = vy; b.cool = 0.05; b.flash = 0.25; b.jumping = false;
  emit(g, 'teleport', { from: A, to: B, speed: Math.hypot(vx, vy) });
}
function portalCross(g, b, axis, np) {
  if (b.cool > 0) return false;
  for (let o = 0; o < 2; o++) for (let k = 0; k < 3; k++) {
    const P = g.portals[o][k]; if (!P) continue;
    if (axis === 'x') {
      if (P.nx === 0 || b.vx * P.nx >= 0) continue;
      const oldL = (b.x - P.nx * b.w / 2 - P.x) * P.nx, newL = (np - P.nx * b.w / 2 - P.x) * P.nx;
      if (oldL < -2 || newL > 0 || Math.abs(b.y - P.y) > PLEN / 2 - b.h / 2 + 8) continue;
    } else {
      if (P.ny === 0 || b.vy * P.ny >= 0) continue;
      const oldL = (b.y - P.ny * b.h / 2 - P.y) * P.ny, newL = (np - P.ny * b.h / 2 - P.y) * P.ny;
      if (oldL < -2 || newL > 0 || Math.abs(b.x - P.x) > PLEN / 2 - b.w / 2 + 6) continue;
    }
    const out = exitFor(g, o, k); if (!out) continue;
    teleport(g, b, P, out); return true;
  }
  return false;
}

// ---------- physics ----------
function collideX(g, b) {
  const y0 = Math.floor((b.y - b.h / 2 + 0.5) / T), y1 = Math.floor((b.y + b.h / 2 - 0.5) / T);
  if (b.vx > 0) { const cx = Math.floor((b.x + b.w / 2) / T); for (let cy = y0; cy <= y1; cy++) if (solidAt(g, cx, cy)) { b.x = cx * T - b.w / 2 - 0.01; b.vx = 0; return; } }
  else if (b.vx < 0) { const cx = Math.floor((b.x - b.w / 2) / T); for (let cy = y0; cy <= y1; cy++) if (solidAt(g, cx, cy)) { b.x = (cx + 1) * T + b.w / 2 + 0.01; b.vx = 0; return; } }
}
function collideY(g, b) {
  const x0 = Math.floor((b.x - b.w / 2 + 0.5) / T), x1 = Math.floor((b.x + b.w / 2 - 0.5) / T);
  if (b.vy > 0) { const cy = Math.floor((b.y + b.h / 2) / T); for (let cx = x0; cx <= x1; cx++) if (solidAt(g, cx, cy)) { b.y = cy * T - b.h / 2 - 0.01; b.vy = 0; b.onGround = true; return; } }
  else if (b.vy < 0) { const cy = Math.floor((b.y - b.h / 2) / T); for (let cx = x0; cx <= x1; cx++) if (solidAt(g, cx, cy)) { b.y = (cy + 1) * T + b.h / 2 + 0.01; b.vy = 0; return; } }
}
function moveBody(g, b, dt, plats) {
  b.cool = Math.max(0, b.cool - dt); b.flash = Math.max(0, b.flash - dt);
  const nx = b.x + b.vx * dt;
  if (b.vx !== 0 && portalCross(g, b, 'x', nx)) return;
  b.x = nx; collideX(g, b);
  const prevBottom = b.y + b.h / 2, ny = b.y + b.vy * dt; b.onGround = false;
  if (b.vy !== 0 && portalCross(g, b, 'y', ny)) return;
  b.y = ny; collideY(g, b);
  if (plats && b.vy >= 0) for (const o of plats) {
    if (o === b) continue;
    const top = o.y - o.h / 2;
    if (Math.abs(b.x - o.x) < (b.w + o.w) / 2 - 2 && prevBottom <= top + 0.5 && b.y + b.h / 2 >= top) { b.y = top - b.h / 2; b.vy = 0; b.onGround = true; }
  }
}
const approach = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);

// ---------- actions ----------
export function grab(g, p) {
  if (p.hold >= 0) {
    const c = g.cubes[p.hold]; c.held = -1; p.hold = -1;
    let fx = p.x + p.f * (p.w / 2 + c.w / 2 + 2); const fy = p.y + p.h / 2 - c.h / 2 - 0.5;
    if (overlapsSolid(g, fx, fy, c.w, c.h)) fx = p.x;
    c.x = fx; c.y = fy; c.vx = p.vx * 0.8; c.vy = p.vy; emit(g, 'drop', { x: c.x, y: c.y }); return;
  }
  let best = -1, bd = 48;
  g.cubes.forEach((c, i) => { if (c.held >= 0) return; const d = Math.hypot(c.x - (p.x + p.f * 10), c.y - p.y); if (d < bd) { bd = d; best = i; } });
  if (best >= 0) { g.cubes[best].held = p.id; p.hold = best; emit(g, 'grab', { x: p.x, y: p.y }); }
}
function respawnCube(g, c) {
  if (c.held >= 0) { g.players[c.held].hold = -1; c.held = -1; }
  emit(g, 'cubeReset', { x: c.x, y: c.y });
  c.x = c.spawn.x; c.y = c.spawn.y; c.vx = c.vy = 0; c.flash = 0.4;
}
function kill(g, p) {
  emit(g, 'die', { o: p.id, x: p.x, y: p.y });
  if (p.hold >= 0) respawnCube(g, g.cubes[p.hold]);
  Object.assign(p, { x: p.spawn.x, y: p.spawn.y, vx: 0, vy: 0, flash: 0.5, jumping: false });
}
export function clearPortals(g, p) {
  if (!g.portals[p.id].some(Boolean)) return false;
  g.portals[p.id].forEach(q => q && emit(g, 'vanish', { o: q.o, k: q.k, x: q.x, y: q.y }));
  g.portals[p.id] = [null, null, null]; p.sel = 0; return true;
}
// A closing door shoves anything in the doorway out, so it can't be propped open.
function pushOutOfDoors(g, b) {
  for (let n = 0; n < 3; n++) {
    const [x0, x1, y0, y1] = cellsOf(b);
    let d = null;
    for (let cy = y0; cy <= y1 && !d; cy++) for (let cx = x0; cx <= x1; cx++) if (cell(g, cx, cy) === 'D') { d = { cx, cy }; break; }
    if (!d) return;
    const opts = [[d.cx * T - b.w / 2 - 0.01 - b.x, 0], [(d.cx + 1) * T + b.w / 2 + 0.01 - b.x, 0], [0, d.cy * T - b.h / 2 - 0.01 - b.y], [0, (d.cy + 1) * T + b.h / 2 + 0.01 - b.y]]
      .sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
    const ok = opts.find(([dx, dy]) => !overlapsSolid(g, b.x + dx, b.y + dy, b.w, b.h));
    if (!ok) { g.players.includes(b) ? kill(g, b) : respawnCube(g, b); return; }
    b.x += ok[0]; b.y += ok[1]; if (ok[0]) b.vx = 0; if (ok[1]) b.vy = 0;
  }
}

// ---------- step ----------
// inp: {left,right,jumpHeld,aimUp,aimDown,swapHeld, stick:{x,y}|null, aimAt:{x,y}|null, jump,fire,swap,grab (presses)}
function stepPlayer(g, p, inp, dt) {
  const n = MODES[g.mode].slots[p.id]; if (p.sel >= n) p.sel = 0;
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  if (inp.aimAt) { const dx = inp.aimAt.x - p.x, dy = inp.aimAt.y - (p.y - 6); p.f = dx >= 0 ? 1 : -1; p.elev = Math.atan2(-dy, Math.abs(dx) || 0.001); }
  else if (dir) p.f = dir;
  if (inp.stick) { p.f = inp.stick.x >= 0 ? 1 : -1; p.elev = Math.atan2(-inp.stick.y, Math.abs(inp.stick.x) || 0.001); }
  if (inp.aimUp) p.elev += 2.4 * dt; if (inp.aimDown) p.elev -= 2.4 * dt;
  p.elev = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, p.elev));
  if (inp.swap && n > 1) { p.sel = (p.sel + 1) % n; emit(g, 'swap', { o: p.id }); }
  if (inp.swapHeld) {
    p.clr += dt;
    if (p.clr >= CLEARHOLD && !p.cleared) { p.cleared = true; if (clearPortals(g, p)) emit(g, 'cleared', { o: p.id }); }
  } else { p.clr = 0; p.cleared = false; }
  if (inp.fire) fire(g, p);
  if (inp.grab) grab(g, p);
  if (p.onGround) p.vx = approach(p.vx, dir * RUN, GACC * dt);
  else if (dir) { if (p.vx * dir < RUN) p.vx = approach(p.vx, dir * RUN, AACC * dt); }
  else p.vx = approach(p.vx, 0, 180 * dt);
  p.coyote = p.onGround ? 0.08 : p.coyote - dt; p.jbuf = inp.jump ? 0.12 : p.jbuf - dt;
  if (p.jbuf > 0 && p.coyote > 0) { p.vy = -JUMP; p.jbuf = 0; p.coyote = 0; p.jumping = true; emit(g, 'jump', { o: p.id, x: p.x, y: p.y + p.h / 2 }); }
  if (p.jumping && !inp.jumpHeld && p.vy < -220) { p.vy = -220; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;
  p.vy = Math.min(MAXV, p.vy + G * dt);
  const wasGround = p.onGround, fall = p.vy;
  moveBody(g, p, dt, [g.players[1 - p.id], ...g.cubes.filter(c => c.held < 0)]);
  if (p.onGround && !wasGround && fall > 250) { p.landT = 0.12; emit(g, 'land', { o: p.id, x: p.x, y: p.y + p.h / 2, speed: fall }); }
  p.landT = Math.max(0, p.landT - dt);
  p.runT = p.onGround && Math.abs(p.vx) > 20 ? p.runT + dt * Math.abs(p.vx) / RUN : 0;
}

const NONE = {};
export function step(g, dt, inputs = [NONE, NONE]) {
  g.time += dt;
  g.players.forEach(p => stepPlayer(g, p, inputs[p.id] || NONE, dt));
  for (const c of g.cubes) {
    c.flash = Math.max(0, c.flash - dt);
    if (c.held >= 0) { const p = g.players[c.held]; c.x = p.x + p.f * (p.w / 2 + c.w / 2 - 2); c.y = p.y - 6; c.vx = p.vx; c.vy = p.vy; continue; }
    c.vy = Math.min(MAXV, c.vy + G * dt); if (c.onGround) c.vx = approach(c.vx, 0, 900 * dt);
    moveBody(g, c, dt, null);
  }
  // hazards and triggers
  const bodies = [...g.players, ...g.cubes.filter(c => c.held < 0)];
  for (const b of bodies) {
    const isP = g.players.includes(b); if (isP) b.inExit = false;
    const [x0, x1, y0, y1] = cellsOf(b);
    let dead = false, fz = false;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const c = cell(g, cx, cy);
      if (c === '^' && b.y + b.h / 2 > cy * T + 10) dead = true;
      if (c === '~') fz = true;
      if (c === 'E' && isP) b.inExit = true;
    }
    if (b.y > g.H * T + 64) dead = true;
    if (dead) { isP ? kill(g, b) : respawnCube(g, b); continue; }
    if (fz) { if (isP) { if (clearPortals(g, b)) emit(g, 'fizzle', { o: b.id }); } else respawnCube(g, b); }
  }
  const hits = (b, x0, y0, x1, y1) => b.x + b.w / 2 > x0 && b.x - b.w / 2 < x1 && b.y + b.h / 2 > y0 && b.y - b.h / 2 < y1;
  for (const bt of g.buttons) {
    const x0 = bt.x * T + 3, x1 = bt.x * T + T - 3, y1 = (bt.y + 1) * T, y0 = y1 - 10;
    const on = bodies.some(b => hits(b, x0, y0, x1, y1 + 1));
    if (on !== bt.on) emit(g, 'button', { on, x: bt.x, y: bt.y });
    bt.on = on;
  }
  const open = g.buttons.length === 0 || g.buttons.every(b => b.on);
  if (open !== g.doorsOpen) emit(g, 'door', { open });
  g.doorsOpen = open;
  if (!g.doorsOpen) for (const b of bodies) pushOutOfDoors(g, b);
  if (g.state === 'play' && g.players.every(p => p.inExit)) { g.state = 'done'; emit(g, 'complete'); }
}
