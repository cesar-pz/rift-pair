// Keyboard, mouse and gamepads -> per-player input objects for sim.step().
import { T } from './config.js';

export const KB = [
  { left: 'KeyA', right: 'KeyD', jump: 'KeyW', grab: 'KeyS', up: 'KeyQ', down: 'KeyE', fire: 'KeyF', swap: 'KeyR' },
  { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', grab: 'ArrowDown', up: 'Comma', down: 'Period', fire: 'Slash', swap: 'KeyM' },
];
const GAMEKEYS = new Set(KB.flatMap(k => Object.values(k)).concat(['Backspace', 'Space', 'Tab']));
const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;

export function createInput(canvas, getWorld) {
  const keys = new Set(), edges = [{}, {}], padPrev = [[], []], mouse = { x: 0, y: 0, right: false }, mouseAim = [false, false];
  const st = { solo: false, active: 0, enabled: false, onAction: null };

  function switchActive() {
    if (!st.solo) return;
    const m = mouseAim[st.active]; mouseAim[st.active] = false; edges[st.active] = {};
    st.active = 1 - st.active; mouseAim[st.active] = m;
    st.onAction && st.onAction('switched');
  }
  const owner = () => st.solo ? st.active : 0;

  addEventListener('keydown', e => {
    if (typing(e)) return;
    if (st.enabled && GAMEKEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (st.enabled && !keys.has(e.code)) KB.forEach((k, i) => {
      const t = st.solo ? st.active : i;
      for (const a of ['jump', 'grab', 'fire', 'swap']) if (k[a] === e.code) edges[t][a] = true;
      if (e.code === k.up || e.code === k.down) mouseAim[t] = false;
    });
    keys.add(e.code);
    if (st.enabled && e.code === 'Tab') switchActive();
    st.onAction && st.onAction(e.code, e);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); mouse.right = false; });
  const toWorld = e => { const r = canvas.getBoundingClientRect(), w = getWorld(); return { x: (e.clientX - r.left) / r.width * w.W * T, y: (e.clientY - r.top) / r.height * w.H * T }; };
  canvas.addEventListener('mousemove', e => { if (!st.enabled) return; Object.assign(mouse, toWorld(e)); mouseAim[owner()] = true; });
  canvas.addEventListener('mousedown', e => {
    if (!st.enabled) return;
    const o = owner(); Object.assign(mouse, toWorld(e)); mouseAim[o] = true;
    if (e.button === 0) edges[o].fire = true;
    if (e.button === 2) { edges[o].swap = true; mouse.right = true; }
  });
  addEventListener('mouseup', e => { if (e.button === 2) mouse.right = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  function pads() { return navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; }
  function padFor(i) {
    const ps = pads();
    if (st.solo) return i === st.active ? ps[0] || null : null;
    if (ps.length >= 2) return ps[i];
    if (ps.length === 1 && i === 1) return ps[0];
    return null;
  }
  function read(i) {
    // in 1-player mode both key sets drive the active robot and the idle one gets nothing
    const ks = st.solo ? (i === st.active ? KB : []) : [KB[i]], any = a => ks.some(k => keys.has(k[a])), e = edges[i];
    const inp = { left: any('left'), right: any('right'), jumpHeld: any('jump'), aimUp: any('up'), aimDown: any('down'), stick: null,
      swapHeld: any('swap') || (mouse.right && i === owner()), aimAt: mouseAim[i] ? { x: mouse.x, y: mouse.y } : null };
    const pad = padFor(i), pi = st.solo ? 0 : i;
    if (pad) {
      const b = n => !!(pad.buttons[n] && pad.buttons[n].pressed), ax = pad.axes;
      if ((ax[0] || 0) < -0.35 || b(14)) inp.left = true;
      if ((ax[0] || 0) > 0.35 || b(15)) inp.right = true;
      if (b(0) || b(12)) inp.jumpHeld = true;
      if (b(4) || b(3)) inp.swapHeld = true;
      const now = [b(0) || b(12), b(7) || b(5), b(4) || b(3), b(2), b(1) || b(8), b(9)], pv = padPrev[pi];
      if (now[0] && !pv[0]) e.jump = true; if (now[1] && !pv[1]) e.fire = true; if (now[2] && !pv[2]) e.swap = true; if (now[3] && !pv[3]) e.grab = true;
      padPrev[pi] = now;
      const rx = ax[2] || 0, ry = ax[3] || 0;
      if (Math.hypot(rx, ry) > 0.5) { inp.stick = { x: rx, y: ry }; mouseAim[i] = false; inp.aimAt = null; }
      if (st.solo && now[4] && !pv[4]) switchActive();
      if (now[5] && !pv[5]) st.onAction && st.onAction('Escape');
    }
    Object.assign(inp, e); edges[i] = {};
    return inp;
  }
  return {
    poll: () => [read(0), read(1)],
    reset() { edges[0] = {}; edges[1] = {}; mouseAim[0] = mouseAim[1] = false; st.active = 0; },
    switchActive, state: st,
  };
}
