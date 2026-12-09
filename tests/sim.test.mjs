// Solution replays for the campaign, plus regression tests for exploits found in playtesting.
// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { T, STEP, PH } from '../src/config.js';
import { createGame, step, placement, fire } from '../src/sim.js';
import { CAMPAIGN, SANDBOX } from '../src/levels.js';
import { encodeLevel, decodeLevel, sanitizeLevel, checkLevel } from '../src/share.js';

const level = id => CAMPAIGN.find(l => l.id === id);
const NONE = {};
const floorY = row => (row + 1) * T - PH / 2 - 0.02;
// Put a portal on a tile face, the same way fire() would after its raycast.
function place(g, o, k, cx, cy, nx, ny, along = 0.5) {
  const hit = { cx, cy, nx, ny, x: ny ? (cx + along) * T : (nx < 0 ? cx * T : (cx + 1) * T), y: nx ? (cy + along) * T : (ny < 0 ? cy * T : (cy + 1) * T) };
  const pl = placement(g, o, hit, k);
  assert.ok(pl, `portal ${o}/${k} should fit at ${cx},${cy}`);
  g.portals[o][k] = { ...pl, o, k, stamp: ++g.stamp, born: 0 };
  return pl;
}
// Walk each robot toward a target x, stopping once it is in the exit.
const toward = (p, x) => p.inExit ? NONE : { left: p.x > x + 4, right: p.x < x - 4 };
function run(g, seconds, ctrl) {
  for (let i = 0; i < seconds / STEP; i++) { step(g, STEP, ctrl(g)); if (g.state === 'done') return i * STEP; }
  return null;
}

test('every campaign map is rectangular and has both starts and an exit', () => {
  for (const l of [...CAMPAIGN, SANDBOX]) {
    assert.ok(l.map.every(r => r.length === l.map[0].length), `${l.name} rows differ in length`);
    assert.deepEqual(checkLevel(l), [], `${l.name}: ${checkLevel(l).join(' ')}`);
  }
});

test('Linked: Blue walks through the low wall portal, both reach the ledge', () => {
  const g = createGame(level('linked')), [B, O] = g.players;
  // the real firing code: Blue straight left, Orange up at the high right wall
  B.f = -1; B.elev = 0; fire(g, B);
  O.f = 1; O.elev = Math.atan2(362, 720); fire(g, O);
  assert.ok(g.portals[0][0] && g.portals[1][0], 'both portals placed');
  const t = run(g, 8, g => g.players.map(p => p.x > 20 * T ? toward(p, 26.5 * T) : { left: true }));
  assert.ok(t !== null, 'chamber not completed');
});

test('Freefall: the fall speed carries both robots up onto the ledge', () => {
  const g = createGame(level('freefall'));
  place(g, 0, 0, 14, 16, 0, -1, 1); // floor where a full-speed run off the shelf lands
  place(g, 1, 0, 19, 16, 0, -1, 1); // floor beside the ledge
  const t = run(g, 10, g => g.players.map(p => p.x > 21 * T && p.y < 7 * T ? toward(p, 26.5 * T) : { right: true }));
  assert.ok(t !== null, 'chamber not completed');
});

test('Freefall: robots stuck in the pit can get back onto the shelf', () => {
  const g = createGame(level('freefall'));
  g.players.forEach((p, i) => { p.x = (15 + i * 2) * T; p.y = floorY(15); });
  place(g, 0, 0, 10, 16, 0, -1, 1); // pit floor
  place(g, 1, 0, 3, 0, 0, 1, 1);    // ceiling above the shelf
  run(g, 6, g => g.players.map(p => p.y > 6 * T ? { left: true } : NONE));
  assert.ok(g.players.every(p => p.y < 5 * T && p.x < 9 * T), 'both back on the shelf');
});

test('Dead Weight: weight on the button opens the door and both walk in', () => {
  const g = createGame(level('dead-weight')), [B, O] = g.players, c = g.cubes[0];
  c.x = 3 * T + 16; c.y = 16 * T - 12 - 0.02; B.x = 20 * T; O.x = 18 * T;
  assert.ok(run(g, 4, g => g.players.map(p => toward(p, 27.5 * T))) !== null);
});

test('Dead Weight: a robot standing in the doorway cannot hold the door open', () => {
  const g = createGame(level('dead-weight')), [B, O] = g.players;
  O.x = 3 * T + 16; O.y = floorY(15); B.x = 23 * T + 16; B.y = floorY(15);
  run(g, 0.2, () => [NONE, NONE]);
  assert.equal(g.doorsOpen, true);
  O.x = 10 * T; run(g, 0.2, () => [NONE, NONE]);
  assert.equal(g.doorsOpen, false);
  assert.ok(B.x + B.w / 2 <= 23 * T || B.x - B.w / 2 >= 24 * T, 'Blue was pushed out of the doorway');
});

test('Dead Weight: the exit room floor takes no portals', () => {
  const g = createGame(level('dead-weight'));
  assert.equal(placement(g, 0, { cx: 25, cy: 16, x: 25.5 * T, y: 16 * T, nx: 0, ny: -1 }, 0), null);
});

test('Division of Labor: Blue lifts both onto the block, Orange gets both into the alcove', () => {
  const g = createGame(level('division'));
  place(g, 0, 0, 0, 14, 1, 0, 1);  // blue wall panel, low
  place(g, 0, 1, 12, 0, 0, 1, 1);  // blue ceiling panel
  place(g, 1, 0, 14, 8, 0, -1, 1); // top of the middle block
  place(g, 1, 1, 29, 4, -1, 0, 1); // orange panel in the alcove
  const t = run(g, 12, g => g.players.map(p => p.y > 9 * T ? { left: true } : p.x < 22 * T ? { right: true } : toward(p, 26.5 * T)));
  assert.ok(t !== null, 'chamber not completed');
});

test('Terminal Velocity: both robots build speed in their own pit and fly out together', () => {
  const g = createGame(level('terminal-velocity')), P = g.players, lane = [4, 7];
  P.forEach((p, i) => { p.x = lane[i] * T; p.y = 9 * T; p.f = 1; p.elev = -Math.PI / 2; fire(g, p); p.elev = Math.PI / 2; fire(g, p); p.vx = p.vy = 0; });
  assert.ok(P.every(p => g.portals[p.id][0] && g.portals[p.id][1]), 'pit and ceiling portals placed for both');
  const rows = [[70, 90], [135, 150]], fired = [false, false], maxV = [0, 0];
  const t = run(g, 20, g => {
    P.forEach((p, i) => {
      maxV[i] = Math.max(maxV[i], p.vy);
      const eye = p.y - 6;
      if (!fired[i] && g.time > 2 && p.vy > 1300 && p.x < 9 * T && eye > rows[i][0] && eye < rows[i][1]) { p.f = -1; p.elev = 0; fire(g, p); fired[i] = !!g.portals[i][2]; }
    });
    return P.map(p => p.x > 22 * T && p.onGround ? toward(p, 26.5 * T) : NONE);
  });
  assert.deepEqual(maxV, [1500, 1500]);
  assert.ok(t !== null, 'chamber not completed');
});

test('Daylight: walk out together', () => {
  const g = createGame(level('daylight'));
  assert.ok(run(g, 10, g => g.players.map(p => toward(p, 27.5 * T))) !== null);
});

test('share links round-trip and reject junk', async () => {
  const lv = sanitizeLevel({ ...SANDBOX, name: 'My <b>chamber</b>', hint: 'x'.repeat(500) });
  const code = await encodeLevel(lv);
  assert.ok(code.length < 600, `link too long: ${code.length}`);
  const back = await decodeLevel(code);
  assert.equal(back.name, 'My <b>chamber</b>'); // kept as text; the page renders it with textContent
  assert.equal(back.hint.length, 200);
  assert.deepEqual(back.map, lv.map);
  await assert.rejects(decodeLevel('qqqq'));
  const odd = sanitizeLevel({ map: ['#Z###', '#...', '#a.b#', '#..E#', '#####'], mode: 'nope' });
  assert.equal(odd.map[0], '#.###'); // unknown tiles become empty
  assert.equal(odd.map[1], '#....'); // short rows are padded
  assert.equal(odd.mode, 'pair');
});
