import { T, STEP, MODES } from './config.js';
import { createGame, step, setMode, aimInfo } from './sim.js';
import { CAMPAIGN } from './levels.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { unlockAudio, play, playEvents, isMuted, setMuted } from './audio.js';
import { decodeLevel } from './share.js';
import { createEditor } from './editor.js';
import { PORTAL } from './art.js';

const $ = id => document.getElementById(id);
const cv = $('c');
const R = createRenderer(cv);
const app = { mode: 'title', g: null, level: null, src: null, paused: false, cover: 1, coverTarget: 0, coverCb: null, doneT: -1, nearNote: -1, statusT: 0 };
const input = createInput(cv, () => app.g || { W: 30, H: 17 });
const editor = createEditor({ canvas: cv, renderer: R, onTest: startTest, onStatus: s => setStatus(s, 5) });
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
let unlocked = Math.max(1, Math.min(CAMPAIGN.length, +store('riftpair.unlocked') || 1));
input.state.solo = store('riftpair.players') === '1';

// ---------- screen sizing: whole-pixel scaling where it fits ----------
function fit() {
  const avail = $('view').clientWidth - 4, maxH = Math.max(220, innerHeight - 230);
  let s = Math.min(avail / cv.width, maxH / cv.height); if (s >= 2) s = Math.floor(s);
  cv.style.width = Math.round(cv.width * s) + 'px'; cv.style.height = Math.round(cv.height * s) + 'px';
}
new ResizeObserver(fit).observe($('view'));
addEventListener('resize', fit);

// ---------- overlays and text ----------
const overlays = ['titleOv', 'pauseOv', 'doneOv'];
function showOverlay(id) { overlays.forEach(o => { $(o).hidden = o !== id; }); syncInput(); }
function syncInput() { input.state.enabled = app.mode === 'play' && !app.paused && overlays.every(o => $(o).hidden) && app.doneT < 0; }
function setStatus(text, secs = 2.5) { $('status').textContent = text; app.statusT = secs; }
let hudKey = '';
function updateHUD() {
  const g = app.g; if (!g) return;
  const m = MODES[g.mode], playing = app.mode === 'play', solo = input.state.solo, act = input.state.active;
  const chip = p => {
    let s = `<span class="who">${p.id ? 'Orange' : 'Blue'}</span>`;
    for (let k = 0; k < m.slots[p.id]; k++) s += `<i class="slot${g.portals[p.id][k] ? ' on' : ''}${k === p.sel && m.slots[p.id] > 1 ? ' sel' : ''}" style="--pc:${PORTAL[p.id][k]}"></i>`;
    return s;
  };
  const c0 = playing ? chip(g.players[0]) : '', c1 = playing ? chip(g.players[1]) : '';
  const key = [c0, c1, g.mode, solo, act, app.mode, app.src && app.src.kind, app.level && app.level.name].join('|');
  if (key === hudKey) return; hudKey = key;
  $('hud0').innerHTML = c0; $('hud1').innerHTML = c1;
  $('hud0').classList.toggle('idle', solo && act !== 0); $('hud1').classList.toggle('idle', solo && act !== 1);
  const lv = app.level, src = app.src || {};
  $('floor').textContent = app.mode === 'editor' ? 'Level editor' : src.kind === 'campaign' ? `${lv.floor} · ${lv.depth ? '−' + lv.depth : 0} m` : src.kind === 'test' ? 'Test play' : src.kind === 'custom' ? 'Shared chamber' : '';
  $('lvlName').textContent = app.mode === 'title' ? 'Rift Pair' : (lv.name || 'Untitled chamber');
  $('lvlMode').textContent = app.mode === 'title' ? '' : `${m.name}: ${m.label}${solo && playing ? ' · Tab switches robot' : ''}`;
}
function setInfo(lv) {
  $('unlock').textContent = lv.unlock || '';
  $('hint').textContent = lv.hint || 'No hint for this one.';
  $('hintRow').hidden = false; $('note').hidden = true;
}

// ---------- loading chambers ----------
function load(level, src) {
  app.level = level; app.src = src; app.g = createGame(level); app.mode = 'play'; app.paused = false;
  app.doneT = -1; app.nearNote = -1; app.cover = 1; app.coverTarget = 0; app.coverCb = null;
  R.setGame(app.g); fit(); input.reset(); editor.close(); hudKey = '';
  setInfo(level); showOverlay(null);
  if (src.kind === 'test') setStatus('Testing your chamber. Esc goes back to the editor.', 4);
}
function startCampaign(i) { load(CAMPAIGN[i], { kind: 'campaign', i }); }
function startTest(lv) { load({ ...lv }, { kind: 'test' }); }
function restart() { if (app.level) load(app.level, app.src); }

function onComplete() {
  const src = app.src;
  if (src.kind === 'campaign') {
    unlocked = Math.max(unlocked, Math.min(CAMPAIGN.length, src.i + 2)); store('riftpair.unlocked', String(unlocked));
    if (app.level.ending) return showEnding();
    return startCampaign(src.i + 1);
  }
  if (src.kind === 'test') { openEditor(null); setStatus('Test passed: both robots reached the exit. Your chamber is ready to share.', 6); return; }
  app.cover = 0; app.coverTarget = 0;
  done('Chamber complete', app.level.name, [['Play again', restart], ['Edit this chamber', () => { location.hash = 'edit=' + src.code; }], ['Make your own', goEditor]]);
}
function done(title, text, buttons, soft = false) {
  $('doneOv').classList.toggle('soft', soft);
  $('doneTitle').textContent = title; $('doneText').textContent = text;
  const box = $('doneBtns'); box.innerHTML = '';
  buttons.forEach(([label, fn], i) => { const b = document.createElement('button'); b.className = 'btn' + (i ? '' : ' primary'); b.textContent = label; b.addEventListener('click', fn); box.append(b); });
  showOverlay('doneOv'); box.firstChild && box.firstChild.focus();
}
function showEnding() {
  app.cover = 0; app.coverTarget = 0; app.paused = true;
  setStatus('');
  done('Daylight', 'Two robots stand in the grass. Behind them, four hundred metres of facility. Ahead, everything else.',
    [['Build a chamber', goEditor], ['Chambers', () => showChambers()], ['Title screen', () => { location.hash = ''; showTitle(); }]], true);
}

// ---------- menus ----------
function showTitle() {
  app.mode = 'title'; app.src = null; app.paused = false; editor.close();
  app.level = CAMPAIGN[0]; app.g = createGame(CAMPAIGN[0]); R.setGame(app.g); fit(); hudKey = '';
  app.cover = 0; app.coverTarget = 0;
  $('startBtn').textContent = unlocked > 1 ? `Continue: ${CAMPAIGN[unlocked - 1].floor}` : 'Start';
  $('unlock').textContent = ''; $('note').hidden = true; $('hint').textContent = 'Two players share one keyboard, or play solo and switch robots with Tab.';
  showOverlay('titleOv'); $('startBtn').focus();
}
function showChambers(fromGame) {
  app.paused = true;
  const box = $('levels'); box.innerHTML = '';
  CAMPAIGN.forEach((c, i) => {
    const b = document.createElement('button'), lock = i >= unlocked;
    b.className = 'btn'; b.disabled = lock;
    const t = document.createElement('span'); t.textContent = `${i + 1}. ${c.name}`;
    const s = document.createElement('small'); s.textContent = lock ? 'Locked' : `${c.floor} · ${MODES[c.mode].name}`;
    b.append(t, s); b.addEventListener('click', () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); startCampaign(i); });
    box.append(b);
  });
  const inGame = fromGame && app.mode === 'play';
  $('pauseTitle').textContent = inGame ? 'Paused' : 'Chambers';
  $('pauseBtns').querySelectorAll('[data-go=resume],[data-go=restart]').forEach(b => { b.hidden = !inGame; });
  box.hidden = app.src && app.src.kind !== 'campaign' && inGame;
  showOverlay('pauseOv');
}
function resume() { app.paused = false; showOverlay(null); }
function pauseToggle() {
  if (app.mode !== 'play' || app.doneT >= 0) return;
  if (app.src.kind === 'test') return openEditor(null);
  if (!$('pauseOv').hidden) return resume();
  if (!$('doneOv').hidden) return;
  showChambers(true);
}
function goEditor() { if (location.hash === '#edit') openEditor(null); else location.hash = 'edit'; }
function openEditor(level) {
  app.mode = 'editor'; app.paused = false; app.src = null; showOverlay(null);
  editor.open(level); app.g = R.game; app.level = editor.level; app.cover = 0; app.coverTarget = 0; hudKey = ''; fit();
  $('unlock').textContent = ''; $('note').hidden = true; $('hint').textContent = 'Paint with the tiles below. Test play to check it can be solved, then copy the play link to share it.';
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-players]'); if (!b) return;
  play('ui');
  if (b.dataset.players) { input.state.solo = b.dataset.players === '1'; input.reset(); store('riftpair.players', input.state.solo ? '1' : '2'); syncSeg(); hudKey = ''; return; }
  const go = b.dataset.go;
  if (go === 'chambers') showChambers(false);
  else if (go === 'editor') goEditor();
  else if (go === 'resume') resume();
  else if (go === 'restart') restart();
  else if (go === 'title') { if (location.hash) location.hash = ''; showTitle(); }
});
$('startBtn').addEventListener('click', () => startCampaign(unlocked - 1));
function syncSeg() { document.querySelectorAll('[data-players]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.players === '1') === input.state.solo))); }
syncSeg();
function syncMute() { const m = isMuted(); $('mute').textContent = m ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', String(m)); }
$('mute').addEventListener('click', () => { unlockAudio(); setMuted(!isMuted()); syncMute(); });
syncMute();
addEventListener('pointerdown', unlockAudio); addEventListener('keydown', unlockAudio);
if (matchMedia('(pointer: coarse)').matches) $('touchNote').textContent = 'Needs a keyboard or gamepads. On a tablet, pair a Bluetooth controller.';

input.state.onAction = (code, e) => {
  if (code === 'switched') { play('switched'); hudKey = ''; return; }
  if (code === 'Escape') return pauseToggle();
  if (app.mode !== 'play' || app.paused || !input.state.enabled) return;
  if (code === 'Backspace') restart();
  if (code === 'KeyN' && app.src.kind === 'campaign' && app.src.i + 1 < CAMPAIGN.length) {
    unlocked = Math.max(unlocked, app.src.i + 2); store('riftpair.unlocked', String(unlocked)); startCampaign(app.src.i + 1);
  }
};

// ---------- routing: #play=CODE, #edit=CODE, #edit ----------
async function route() {
  const h = location.hash.slice(1);
  try {
    if (h.startsWith('play=')) { const code = h.slice(5), lv = await decodeLevel(code); load(lv, { kind: 'custom', code }); return; }
    if (h.startsWith('edit=')) { const lv = await decodeLevel(h.slice(5)); if (!editor.active || editor.code !== h.slice(5)) openEditor(lv); return; }
    if (h === 'edit') { openEditor(null); return; }
  } catch (err) { showTitle(); setStatus('That level link could not be opened: ' + err.message, 6); return; }
  if (app.mode !== 'play' || (app.src && app.src.kind !== 'campaign')) showTitle();
}
addEventListener('hashchange', route);

// ---------- main loop ----------
const presses = i => ({ ...i, jump: false, fire: false, swap: false, grab: false });
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const g = app.g;
  syncInput();
  if (g && app.mode === 'play' && !app.paused && app.cover < 0.6) {
    acc += dt;
    if (acc >= STEP) {
      const inputs = input.poll(); let n = 0;
      while (acc >= STEP && n < 8) { step(g, STEP, n ? inputs.map(presses) : inputs); acc -= STEP; n++; }
      if (n === 8) acc = 0;
    }
    if (g.events.length) {
      R.handleEvents(g.events); playEvents(g.events);
      for (const e of g.events) {
        if (e.type === 'complete') { app.doneT = 0.9; setStatus(app.level.ending ? 'Outside.' : 'Chamber complete!', 2); }
        if (e.type === 'cleared') setStatus(`${e.o ? 'Orange' : 'Blue'} cleared their portals.`, 1.6);
        if (e.type === 'fizzle') setStatus(`The field wiped ${e.o ? 'Orange' : 'Blue'}’s portals.`, 1.6);
      }
      g.events.length = 0;
    }
    // notes on the walls
    let near = -1;
    (app.level.notes || []).forEach((nt, i) => { if (g.players.some(p => Math.hypot(p.x - (nt.x + 0.5) * T, p.y - (nt.y + 0.5) * T) < 1.6 * T)) near = i; });
    if (near !== app.nearNote) {
      app.nearNote = near;
      if (near >= 0) { $('noteText').textContent = app.level.notes[near].text; $('note').hidden = false; play('note'); } else $('note').hidden = true;
    }
  } else acc = 0;
  if (app.doneT >= 0 && (app.doneT -= dt) < 0) { app.doneT = -1; app.coverTarget = 1; app.coverCb = onComplete; }
  const d = app.coverTarget - app.cover;
  if (d) { app.cover += Math.sign(d) * Math.min(Math.abs(d), dt / 0.35); if (app.cover === app.coverTarget && app.coverCb) { const cb = app.coverCb; app.coverCb = null; cb(); } }
  if (app.statusT > 0 && (app.statusT -= dt) <= 0) $('status').textContent = '';
  if (app.mode === 'editor') { app.g = R.game; app.level = editor.level; }
  if (app.g) {
    const playing = app.mode === 'play';
    R.draw(dt, { solo: input.state.solo && playing, active: input.state.active, aims: playing && !app.paused ? app.g.players.map(p => aimInfo(app.g, p)) : null,
      nearNote: app.nearNote, editor: app.mode === 'editor' ? { hover: editor.hover } : null, cover: app.cover });
    updateHUD();
  }
  requestAnimationFrame(frame);
}

// test hook for the headless suite
window.__rp = { app, input, setMode: m => app.g && setMode(app.g, m) };

if (location.hash) route(); else showTitle();
requestAnimationFrame(frame);
