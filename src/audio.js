// Tiny chiptune-style sound effects synthesized with Web Audio. No audio files.
let ac = null, master = null, muted = false;
const last = {};
try { muted = localStorage.getItem('riftpair.muted') === '1'; } catch (e) { /* storage unavailable */ }

export function unlockAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
}
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m; try { localStorage.setItem('riftpair.muted', m ? '1' : '0'); } catch (e) { /* ignore */ }
  if (master) master.gain.value = m ? 0 : 0.5;
}

function tone(type, f0, f1, dur, vol, delay = 0) {
  const t = ac.currentTime + delay, o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, freq, delay = 0) {
  const t = ac.currentTime + delay, n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq;
  gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(gn); gn.connect(master); s.start(t);
}

const SFX = {
  jump: e => tone('square', 260 + e.o * 40, 520 + e.o * 60, 0.09, 0.06),
  land: e => noise(0.06, Math.min(0.18, e.speed / 6000), 700),
  shot: e => tone('square', e.o ? 820 : 1040, 300, 0.07, 0.035),
  portal: e => { tone('triangle', 420 + e.k * 80, 880 + e.k * 80, 0.14, 0.08); tone('sine', 1300, 1700, 0.1, 0.03, 0.03); },
  miss: () => tone('square', 160, 120, 0.06, 0.04),
  teleport: () => tone('sine', 300, 1400, 0.11, 0.06),
  button: e => e.on ? (tone('square', 600, 600, 0.03, 0.05), tone('square', 900, 900, 0.04, 0.05, 0.04)) : tone('square', 500, 300, 0.05, 0.04),
  door: () => noise(0.22, 0.09, 300),
  die: () => { tone('square', 420, 50, 0.35, 0.07); noise(0.2, 0.08, 1200); },
  grab: () => tone('triangle', 500, 650, 0.05, 0.05),
  drop: () => tone('triangle', 400, 260, 0.05, 0.05),
  cleared: () => tone('triangle', 900, 180, 0.22, 0.06),
  fizzle: () => noise(0.18, 0.06, 3000),
  complete: () => [523, 659, 784, 1046].forEach((f, i) => tone('square', f, f, 0.1, 0.05, i * 0.08)),
  note: () => tone('sine', 880, 990, 0.12, 0.03),
  switched: () => tone('square', 700, 900, 0.05, 0.03),
  ui: () => tone('square', 660, 660, 0.03, 0.03),
};
const GAP = { teleport: 0.06, land: 0.05, shot: 0.03 };

export function play(name, e = {}) {
  if (!ac || muted || !SFX[name]) return;
  const now = ac.currentTime;
  if (last[name] && now - last[name] < (GAP[name] || 0.02)) return;
  last[name] = now; SFX[name](e);
}
export function playEvents(events) { for (const e of events) play(e.type, e); }
