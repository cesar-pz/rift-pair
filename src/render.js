import { T, PLEN, CLEARHOLD } from './config.js';
import { exitFor, aimAngle, gunOrigin } from './sim.js';
import { S, PAL, PORTAL, ROBOT, paintTile, paintBackdrop, robotBody, robotLegs, cubeSprite, noteSprite, px, dither, line } from './art.js';

const K = S / T; // world -> screen pixels (0.5)
const sx = v => Math.round(v * K);

export function createRenderer(canvas) {
  const c = canvas.getContext('2d');
  let g = null, bg = null, theme = 'deep', parts = [], shots = [], shake = 0, doorAnim = 1, time = 0;

  function setGame(ng) {
    g = ng; theme = g.level.theme || 'deep';
    canvas.width = g.W * S; canvas.height = g.H * S;
    c.imageSmoothingEnabled = false;
    bg = document.createElement('canvas'); bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext('2d');
    paintBackdrop(b, g, theme);
    const solid = (x, y) => { const ch = (x < 0 || y < 0 || x >= g.W || y >= g.H) ? 'X' : g.grid[y][x]; return '#X12G'.includes(ch); };
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
      const ch = g.grid[y][x];
      if ('#X12G'.includes(ch)) paintTile(b, ch, x, y, (dx, dy) => solid(x + dx, y + dy));
      else if (ch === 'D') { px(b, x * S, y * S, PAL.steel0, 3, S); px(b, x * S + 13, y * S, PAL.steel0, 3, S); px(b, x * S + 1, y * S, PAL.steel2, 1, S); px(b, x * S + 14, y * S, PAL.steel2, 1, S); }
    }
    parts = []; shots = []; doorAnim = g.doorsOpen ? 1 : 0;
  }

  function burst(x, y, col, n, sp, life = 0.5) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.6), col, grav: 300 }); }
  }
  function dust(x, y, n, sp) { for (let i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 16, y, vx: (Math.random() - 0.5) * sp, vy: -Math.random() * sp * 0.4, life: 0.35, col: theme === 'surface' ? '#c9b89a' : PAL.steel3, grav: 120 }); }

  function handleEvents(events) {
    for (const e of events) {
      if (e.type === 'shot') shots.push({ ...e, col: PORTAL[e.o][e.k], life: 0.1 });
      else if (e.type === 'portal') burst(e.x, e.y, PORTAL[e.o][e.k], 14, 160);
      else if (e.type === 'miss') burst(e.x, e.y, PAL.steel3, 5, 90, 0.3);
      else if (e.type === 'teleport') { burst(e.to.x, e.to.y, PORTAL[e.to.o][e.to.k], 6, 120, 0.3); }
      else if (e.type === 'jump') dust(e.x, e.y, 3, 80);
      else if (e.type === 'land') { dust(e.x, e.y, e.speed > 700 ? 8 : 4, 120); if (e.speed > 900) shake = 0.15; }
      else if (e.type === 'die') { burst(e.x, e.y, ROBOT[e.o].c, 22, 240); burst(e.x, e.y, PAL.panel2, 10, 200); shake = 0.25; }
      else if (e.type === 'vanish' || e.type === 'cubeReset') burst(e.x, e.y, PAL.fizz, 10, 110, 0.4);
    }
  }

  // ---------- dynamic pieces ----------
  function drawCells() {
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
      const ch = g.grid[y][x], X = x * S, Y = y * S;
      if (ch === '^') {
        px(c, X, Y + 6, PAL.acid0, S, S - 6);
        for (let i = 0; i < S; i++) { const h = Math.round(Math.sin(time * 3 + (X + i) * 0.45)); px(c, X + i, Y + 5 + h, PAL.acid1, 1, 2); if ((X + i + Math.floor(time * 6)) % 11 === 0) px(c, X + i, Y + 5 + h, PAL.acid2); }
        const bt = (time * 0.7 + x * 0.37) % 1; if (bt < 0.6) px(c, X + 4 + (x * 5) % 8, Y + S - 2 - Math.floor(bt * 14), PAL.acid1);
      } else if (ch === '~') {
        for (let i = 0; i < 4; i++) { const col = X + 3 + i * 3; for (let k = 0; k < 3; k++) { const yy = Y + ((Math.floor(time * 40) + k * 6 + i * 4 + y * 3) % S); px(c, col, yy, PAL.fizz); } }
        dither(c, X + 3, Y, 10, S, '#9fd8ff22', 1);
        if (y === 0 || g.grid[y - 1][x] !== '~') { px(c, X + 1, Y, PAL.steel1, 14, 3); px(c, X + 2, Y + 2, PAL.fizz, 12, 1); }
        if (y === g.H - 1 || g.grid[y + 1][x] !== '~') { px(c, X + 1, Y + S - 3, PAL.steel1, 14, 3); px(c, X + 2, Y + S - 3, PAL.fizz, 12, 1); }
      } else if (ch === 'D') {
        const h = Math.round(S * (1 - doorAnim));
        for (let r = 0; r < h; r++) for (let i = 0; i < 10; i++) px(c, X + 3 + i, Y + r, ((i + r + (y * S)) >> 2) % 2 ? PAL.hazard : PAL.ink);
        if (h > 0) px(c, X + 3, Y + h - 1, PAL.steel3, 10, 1);
      } else if (ch === 'B') {
        const b = g.buttons.find(q => q.x === x && q.y === y), on = b && b.on;
        px(c, X + 1, Y + 13, PAL.ink, 14, 3); px(c, X + 2, Y + 13, PAL.steel2, 12, 2);
        const cy = on ? 12 : 10; px(c, X + 3, Y + cy, PAL.ink, 10, 13 - cy); px(c, X + 4, Y + cy, on ? PAL.green : PAL.red, 8, 12 - cy); px(c, X + 4, Y + cy, '#ffffff66', 8, 1);
        if (on) dither(c, X + 2, Y + 6, 12, 4, PAL.green + '44', 1);
      } else if (ch === 'E') drawExit(x, y);
    }
  }
  function drawExit(x, y) {
    const X = x * S, Y = (y - 1) * S, inn = g.players.map(p => p.inExit), both = inn[0] && inn[1];
    if (theme === 'surface') { // two pennants on a pole: each rises as its robot arrives
      px(c, X + 7, Y + 2, '#5a4632', 2, 30);
      inn.forEach((on, i) => { const fy = Y + (on ? 3 : 18) + i * 6, col = ROBOT[i].c; px(c, X + 9, fy, col, 6, 2); px(c, X + 9, fy + 2, col, 4, 1); px(c, X + 9, fy + 3, col, 2, 1); });
      return;
    }
    px(c, X, Y, PAL.ink, 16, 32); px(c, X + 1, Y + 1, PAL.steel1, 14, 31);
    px(c, X + 3, Y + 6, PAL.ink, 10, 26); px(c, X + 4, Y + 7, both ? '#1e4a33' : '#0f1d18', 8, 25);
    const glow = inn.filter(Boolean).length;
    if (glow) dither(c, X + 4, Y + 20, 8, 12, PAL.green + (both ? 'cc' : '66'), glow + 1);
    px(c, X + 1, Y + 1, PAL.steel2, 14, 1);
    inn.forEach((on, i) => { const lx = X + 3 + i * 7; px(c, lx, Y + 2, PAL.ink, 3, 3); px(c, lx + 1 - (i ? 0 : 0), Y + 3, on ? ROBOT[i].c : '#2a2838', on ? 2 : 1, 1); if (on) px(c, lx + 1, Y + 2, ROBOT[i].e); });
    px(c, X + 7, Y + 8, PAL.green, 2, 1); px(c, X + 6, Y + 9, PAL.green, 4, 1); // up arrow
  }
  function drawPortal(q) {
    const col = PORTAL[q.o][q.k], live = !!exitFor(g, q.o, q.k), age = Math.min(1, (time - q.born) * 7);
    const vert = q.nx !== 0, cx = sx(q.x) + (vert ? q.nx * 2 : 0), cy = sx(q.y) + (vert ? 0 : q.ny * 2);
    const R = Math.max(1, Math.round(PLEN * K / 2 * age)), r = 3;
    c.save(); if (!live) c.globalAlpha = 0.55;
    for (let i = -R; i <= R; i++) {
      const hw = Math.round(r * Math.sqrt(Math.max(0, 1 - (i / R) ** 2)));
      if (vert) { px(c, cx - hw - 1, cy + i, col, hw * 2 + 3, 1); if (hw >= 1 && Math.abs(i) < R - 1) px(c, cx - hw + 1, cy + i, live ? '#0a0812' : '#2a2838', Math.max(1, hw * 2 - 1), 1); }
      else { px(c, cx + i, cy - hw - 1, col, 1, hw * 2 + 3); if (hw >= 1 && Math.abs(i) < R - 1) px(c, cx + i, cy - hw + 1, live ? '#0a0812' : '#2a2838', 1, Math.max(1, hw * 2 - 1)); }
    }
    if (live) for (let s = 0; s < 2; s++) { const a = time * 2.5 + s * Math.PI + q.k; const ox = Math.round(Math.cos(a) * (vert ? r : R)), oy = Math.round(Math.sin(a) * (vert ? R : r)); px(c, cx + ox, cy + oy, '#ffffff'); }
    c.restore();
  }
  function drawRobot(p, view) {
    const flip = p.f < 0, idle = view.solo && p.id !== view.active, x = sx(p.x), bottom = sx(p.y + p.h / 2);
    const pose = !p.onGround ? (p.vy < 0 ? 'jump' : 'stand') : Math.abs(p.vx) > 20 ? (Math.floor(p.runT * 4) % 2 ? 'runB' : 'runA') : 'stand';
    const bob = p.landT > 0 ? 1 : pose === 'runB' ? -1 : 0, blink = (time + p.id * 1.7) % 3.4 < 0.12;
    if (p.flash > 0) { const rr = Math.round(14 - p.flash * 20); for (let a = 0; a < 16; a++) px(c, x + Math.round(Math.cos(a / 16 * 6.283) * rr), bottom - 11 + Math.round(Math.sin(a / 16 * 6.283) * rr), ROBOT[p.id].e); }
    c.drawImage(robotLegs(p.id, pose, flip), x - 6, bottom - 4);
    c.drawImage(robotBody(p.id, blink, flip), x - 6, bottom - 22 + bob);
    // gun: a short outlined barrel along the aim, tip in the selected portal's colour
    const a = aimAngle(p), o = gunOrigin(p), gx = sx(o.x), gy = sx(o.y) + bob, dx = Math.cos(a), dy = Math.sin(a);
    for (let t = 1; t <= 7; t++) px(c, Math.round(gx + dx * t) - 1, Math.round(gy + dy * t) - 1, PAL.ink, 3, 3);
    for (let t = 1; t <= 6; t++) px(c, Math.round(gx + dx * t), Math.round(gy + dy * t), t < 3 ? PAL.steel2 : PAL.steel3);
    px(c, Math.round(gx + dx * 7), Math.round(gy + dy * 7), PORTAL[p.id][p.sel]);
    if (view.solo && !idle) { const ty = bottom - 30 + Math.round(Math.sin(time * 5)); px(c, x - 2, ty, ROBOT[p.id].c, 5, 1); px(c, x - 1, ty + 1, ROBOT[p.id].c, 3, 1); px(c, x, ty + 2, ROBOT[p.id].c); }
    if (p.clr > 0.12 && !p.cleared) { const n = Math.floor(20 * Math.min(1, p.clr / CLEARHOLD)); for (let i = 0; i < n; i++) { const an = -Math.PI / 2 + i / 20 * 6.283; px(c, x + Math.round(Math.cos(an) * 9), bottom - 17 + Math.round(Math.sin(an) * 9), PAL.fizz); } }
  }
  function drawAim(p, info) {
    if (!info || !info.hit) return;
    const o = gunOrigin(p), x0 = sx(o.x), y0 = sx(o.y), x1 = sx(info.hit.x), y1 = sx(info.hit.y), col = info.ok ? PORTAL[p.id][p.sel] : PAL.steel2;
    c.save(); c.globalAlpha = 0.45; line(c, x0, y0, x1, y1, col, 4); c.restore();
    if (info.ok) { px(c, x1 - 2, y1, col, 5, 1); px(c, x1, y1 - 2, col, 1, 5); }
    else { for (let i = -2; i <= 2; i++) { px(c, x1 + i, y1 + i, col); px(c, x1 + i, y1 - i, col); } }
  }

  function draw(dt, view = {}) {
    if (!g) return;
    time += dt;
    doorAnim += ((g.doorsOpen ? 1 : 0) - doorAnim) * Math.min(1, dt * 10);
    c.save();
    if (shake > 0) { shake -= dt; c.translate(Math.round((Math.random() - 0.5) * 3), Math.round((Math.random() - 0.5) * 3)); }
    c.drawImage(bg, 0, 0);
    (g.level.notes || []).forEach((n, i) => {
      const X = n.x * S + 5, Y = n.y * S + 4;
      if (view.nearNote === i) dither(c, X - 2, Y - 2, 11, 12, PAL.sodium + 'aa', 1 + (Math.floor(time * 3) % 2));
      c.drawImage(noteSprite(), X + 1, Y + 1);
    });
    drawCells();
    g.portals.flat().filter(Boolean).forEach(drawPortal);
    for (const s of shots) { s.life -= dt; c.save(); c.globalAlpha = Math.max(0, s.life / 0.1); line(c, sx(s.x0), sx(s.y0), sx(s.x1), sx(s.y1), s.col); c.restore(); }
    shots = shots.filter(s => s.life > 0);
    const cube = cubeSprite();
    g.cubes.filter(q => q.held < 0).forEach(q => { if (q.flash > 0 && Math.floor(time * 20) % 2) return; c.drawImage(cube, sx(q.x) - 6, sx(q.y) - 6); });
    if (view.aims) g.players.forEach((p, i) => { if (!(view.solo && i !== view.active)) drawAim(p, view.aims[i]); });
    g.players.forEach(p => drawRobot(p, view));
    g.cubes.filter(q => q.held >= 0).forEach(q => c.drawImage(cube, sx(q.x) - 6, sx(q.y) - 6));
    for (const q of parts) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.grav * dt; px(c, sx(q.x), sx(q.y), q.col); }
    parts = parts.filter(q => q.life > 0);
    if (view.editor) drawEditor(view.editor);
    c.restore();
    if (view.cover > 0) drawCover(view.cover);
  }
  // blinds-style wipe used between chambers (0 = clear, 1 = fully covered)
  function drawCover(t) {
    const bands = 12, bh = Math.ceil(canvas.height / bands);
    for (let i = 0; i < bands; i++) px(c, 0, i * bh, PAL.ink, canvas.width, Math.ceil(bh * Math.min(1, t * 1.2 - (i % 2) * 0.1)));
  }
  function drawEditor(ed) {
    c.save(); c.globalAlpha = 0.12;
    for (let x = 0; x <= g.W; x++) px(c, x * S, 0, '#ffffff', 1, canvas.height);
    for (let y = 0; y <= g.H; y++) px(c, 0, y * S, '#ffffff', canvas.width, 1);
    c.restore();
    if (ed.hover) { const { x, y } = ed.hover; c.save(); c.globalAlpha = 0.9; px(c, x * S, y * S, PAL.sodium, S, 1); px(c, x * S, y * S + S - 1, PAL.sodium, S, 1); px(c, x * S, y * S, PAL.sodium, 1, S); px(c, x * S + S - 1, y * S, PAL.sodium, 1, S); c.restore(); }
  }
  return { setGame, handleEvents, draw, get game() { return g; } };
}
