// Levels travel inside the URL hash: JSON -> deflate -> base64url. No server involved.
import { MODES, TILE_CHARS, MAX_W, MAX_H } from './config.js';

const b64 = bytes => { let s = ''; bytes.forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, ch => ch.charCodeAt(0)); };
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
const canZip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

export async function encodeLevel(lv) {
  const json = JSON.stringify({ v: 1, n: lv.name || '', h: lv.hint || '', m: lv.mode, t: lv.theme || 'mid', map: lv.map.join('\n') });
  const raw = new TextEncoder().encode(json);
  return canZip ? 'z' + b64(await pipe(raw, new CompressionStream('deflate-raw'))) : 'j' + b64(raw);
}

// Shared links are untrusted: everything is validated and clamped. Callers must render text with textContent.
export async function decodeLevel(code) {
  if (!code || code.length > 8000) throw new Error('Link is empty or too long');
  const kind = code[0], body = unb64(code.slice(1));
  let bytes;
  if (kind === 'z') { if (!canZip) throw new Error('This browser cannot open compressed level links'); bytes = await pipe(body, new DecompressionStream('deflate-raw')); }
  else if (kind === 'j') bytes = body;
  else throw new Error('Unknown link format');
  const d = JSON.parse(new TextDecoder().decode(bytes));
  return sanitizeLevel({ name: d.n, hint: d.h, mode: d.m, theme: d.t, map: String(d.map || '').split('\n') });
}

export function sanitizeLevel(lv) {
  const rows = (Array.isArray(lv.map) ? lv.map : []).slice(0, MAX_H).map(r => [...String(r).slice(0, MAX_W)].map(ch => TILE_CHARS.has(ch) ? ch : '.').join(''));
  if (!rows.length) throw new Error('Level has no map');
  const W = Math.max(...rows.map(r => r.length));
  if (W < 4 || rows.length < 4) throw new Error('Level is too small');
  return {
    name: String(lv.name || 'Untitled chamber').slice(0, 40), hint: String(lv.hint || '').slice(0, 200),
    mode: MODES[lv.mode] ? lv.mode : 'pair', theme: ['deep', 'mid', 'high', 'surface'].includes(lv.theme) ? lv.theme : 'mid',
    map: rows.map(r => r.padEnd(W, '.')), notes: [],
  };
}

// Problems that make a level unplayable or confusing, shown in the editor.
export function checkLevel(lv) {
  const all = lv.map.join(''), count = ch => all.split(ch).length - 1, out = [];
  if (count('a') !== 1) out.push('Place exactly one Blue start.');
  if (count('b') !== 1) out.push('Place exactly one Orange start.');
  if (!count('E')) out.push('Add an exit.');
  if (count('D') && !count('B')) out.push('Doors with no buttons stay open.');
  if (count('B') && !count('D')) out.push('Buttons do nothing without a door.');
  return out;
}
