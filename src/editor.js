// Level editor: paint tiles on the game canvas, test-play, and share the chamber as a link.
import { TILES } from './config.js';
import { createGame } from './sim.js';
import { CAMPAIGN, SANDBOX } from './levels.js';
import { encodeLevel, sanitizeLevel, checkLevel } from './share.js';
import { S, PAL, ROBOT, paintTile, robotBody, cubeSprite, px } from './art.js';

const $ = id => document.getElementById(id);
const BLANK = { name: 'Untitled chamber', mode: 'pair', theme: 'mid', hint: '', map: [
  '#'.repeat(30),
  ...Array.from({ length: 14 }, () => '#' + '.'.repeat(28) + '#'),
  '#.a.b' + '.'.repeat(20) + 'E...#',
  '#'.repeat(30)] };

function icon(ch) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  px(c, 0, 0, '#1b2130', S, S);
  if ('#X12G'.includes(ch)) paintTile(c, ch, 0, 0, () => false);
  else if (ch === 'a' || ch === 'b') c.drawImage(robotBody(ch === 'a' ? 0 : 1, false, false), 0, 0, 12, 16, 2, 0, 12, 16);
  else if (ch === 'c') c.drawImage(cubeSprite(), 2, 2);
  else if (ch === 'E') { px(c, 3, 1, PAL.ink, 10, 15); px(c, 4, 2, PAL.steel1, 8, 14); px(c, 5, 5, '#0f1d18', 6, 11); px(c, 5, 3, ROBOT[0].c, 2, 1); px(c, 9, 3, ROBOT[1].c, 2, 1); }
  else if (ch === 'B') { px(c, 1, 13, PAL.ink, 14, 3); px(c, 3, 10, PAL.ink, 10, 3); px(c, 4, 10, PAL.red, 8, 2); }
  else if (ch === 'D') { for (let r = 0; r < S; r++) for (let i = 0; i < 10; i++) px(c, 3 + i, r, ((i + r) >> 2) % 2 ? PAL.hazard : PAL.ink); }
  else if (ch === '^') { px(c, 0, 6, PAL.acid0, S, 10); px(c, 0, 5, PAL.acid1, S, 2); }
  else if (ch === '~') { for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) px(c, 3 + i * 3, (k * 6 + i * 4) % S, PAL.fizz); }
  return cv;
}

export function createEditor({ canvas, renderer, onTest, onStatus }) {
  let lv = null, tool = '#', stroke = null, hover = null, code = '', saveTimer = 0, active = false;
  const undo = [];

  // palette
  const pal = $('palette');
  TILES.forEach(t => {
    const b = document.createElement('button');
    b.className = 'btn'; b.type = 'button'; b.dataset.ch = t.ch; b.setAttribute('role', 'radio');
    b.append(icon(t.ch)); const s = document.createElement('span'); s.textContent = t.name; b.append(s);
    b.addEventListener('click', () => setTool(t.ch));
    pal.append(b);
  });
  function setTool(ch) { tool = ch; pal.querySelectorAll('.btn').forEach(b => { const on = b.dataset.ch === ch; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-checked', String(on)); }); }
  setTool('#');

  // templates
  const tpl = $('edTemplate');
  const templates = [['', 'Keep current'], ['blank', 'Empty room'], ['sandbox', 'Sandbox (every element)'], ...CAMPAIGN.map(c => [c.id, `Campaign: ${c.name}`])];
  tpl.innerHTML = templates.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
  tpl.addEventListener('change', () => {
    const v = tpl.value; tpl.value = ''; if (!v) return;
    const src = v === 'blank' ? BLANK : v === 'sandbox' ? SANDBOX : CAMPAIGN.find(c => c.id === v);
    setLevel({ ...src, notes: [] }, true); onStatus('Loaded a template. Ctrl+Z brings back what you had.');
  });

  // fields
  const fields = { edName: 'name', edHint: 'hint', edMode: 'mode', edTheme: 'theme' };
  Object.entries(fields).forEach(([id, key]) => $(id).addEventListener('input', () => { lv[key] = $(id).value; changed(false); }));
  function syncFields() { Object.entries(fields).forEach(([id, key]) => { $(id).value = lv[key]; }); }

  function setLevel(next, pushUndo) {
    if (pushUndo && lv) undo.push(JSON.stringify(lv));
    lv = sanitizeLevel(next); syncFields(); changed(true);
  }
  function changed(redraw) {
    if (redraw) renderer.setGame(createGame(lv));
    const w = checkLevel(lv); $('edWarn').innerHTML = ''; w.forEach(t => { const li = document.createElement('li'); li.textContent = t; $('edWarn').append(li); });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      code = await encodeLevel(lv);
      if (active) history.replaceState(null, '', '#edit=' + code);
      $('edLink').value = link('play');
      try { localStorage.setItem('riftpair.draft', JSON.stringify(lv)); } catch (e) { /* ignore */ }
    }, 200);
  }
  const link = kind => location.href.split('#')[0] + '#' + kind + '=' + code;

  // painting
  const cellAt = e => { const r = canvas.getBoundingClientRect(); return { x: Math.floor((e.clientX - r.left) / r.width * lv.map[0].length), y: Math.floor((e.clientY - r.top) / r.height * lv.map.length) }; };
  function paint(x, y, ch) {
    if (y < 0 || y >= lv.map.length || x < 0 || x >= lv.map[0].length || lv.map[y][x] === ch) return;
    if (ch === 'a' || ch === 'b') lv.map = lv.map.map(r => r.split(ch).join('.'));
    lv.map[y] = lv.map[y].slice(0, x) + ch + lv.map[y].slice(x + 1);
    changed(true);
  }
  canvas.addEventListener('pointerdown', e => {
    if (!active) return;
    e.preventDefault(); canvas.setPointerCapture(e.pointerId);
    undo.push(JSON.stringify(lv));
    stroke = e.button === 2 ? '.' : tool;
    const c = cellAt(e); paint(c.x, c.y, stroke);
  });
  canvas.addEventListener('pointermove', e => {
    if (!active) return;
    hover = cellAt(e);
    if (stroke && (stroke !== 'a' && stroke !== 'b')) paint(hover.x, hover.y, stroke);
  });
  canvas.addEventListener('pointerup', () => { stroke = null; });
  canvas.addEventListener('pointerleave', () => { hover = null; });
  addEventListener('keydown', e => {
    if (!active || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    e.preventDefault();
    if (undo.length) { lv = JSON.parse(undo.pop()); syncFields(); changed(true); onStatus('Undone.'); }
  });

  async function copy(kind) {
    code = await encodeLevel(lv);
    const url = link(kind); $('edLink').value = url;
    try { await navigator.clipboard.writeText(url); onStatus(kind === 'play' ? 'Play link copied. Anyone with it can play your chamber.' : 'Edit link copied. It opens this chamber in the editor.'); }
    catch (e) { $('edLink').focus(); $('edLink').select(); onStatus('Copying was blocked: the link is selected below, copy it from there.'); }
  }
  $('edCopyPlay').addEventListener('click', () => copy('play'));
  $('edCopyEdit').addEventListener('click', () => copy('edit'));
  $('edLink').addEventListener('focus', e => e.target.select());
  $('edTest').addEventListener('click', () => {
    const w = checkLevel(lv).filter(t => /start|exit/.test(t));
    if (w.length) { onStatus(w.join(' ')); return; }
    onTest(lv);
  });

  function draft() { try { return JSON.parse(localStorage.getItem('riftpair.draft')); } catch (e) { return null; } }
  return {
    open(level) { active = true; $('editor').hidden = false; if (level) setLevel(level, !!lv); else if (lv) changed(true); else setLevel(draft() || SANDBOX, false); },
    close() { active = false; stroke = null; hover = null; $('editor').hidden = true; },
    get active() { return active; },
    get level() { return lv; },
    get hover() { return hover; },
    get code() { return code; },
  };
}
