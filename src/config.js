// Physics units are "world pixels": one tile is T=32. The renderer draws at half that (16 px tiles).
export const T = 32, G = 1400, MAXV = 1500, RUN = 230, GACC = 2600, AACC = 1300, JUMP = 560;
export const PLEN = 64, MINOUT = 180, STEP = 1 / 120;
export const PW = 20, PH = 44, CS = 24, CLEARHOLD = 0.6;

// Portal modes. `nets` are groups of [player, slot] that link: entering one exits the newest other one.
export const MODES = {
  half:  { slots: [1, 1], nets: [[[0, 0], [1, 0]]], name: 'Shared link', label: 'One portal each, linked to your partner' },
  pair:  { slots: [2, 2], nets: [[[0, 0], [0, 1]], [[1, 0], [1, 1]]], name: 'Own pair', label: 'Two portals each' },
  chain: { slots: [3, 3], nets: [[[0, 0], [0, 1], [0, 2]], [[1, 0], [1, 1], [1, 2]]], name: 'Relay', label: 'Three portals each: the newest one is the exit' },
};

// Map characters. Order is the editor palette order.
export const TILES = [
  { ch: '.', name: 'Empty' },
  { ch: '#', name: 'Panel (takes portals)' },
  { ch: 'X', name: 'Metal (no portals)' },
  { ch: '1', name: 'Blue-only panel' },
  { ch: '2', name: 'Orange-only panel' },
  { ch: 'G', name: 'Ground (no portals)' },
  { ch: 'a', name: 'Blue start' },
  { ch: 'b', name: 'Orange start' },
  { ch: 'E', name: 'Exit' },
  { ch: 'B', name: 'Button' },
  { ch: 'D', name: 'Door' },
  { ch: 'c', name: 'Weight' },
  { ch: '^', name: 'Acid' },
  { ch: '~', name: 'Fizzler (wipes portals)' },
];
export const TILE_CHARS = new Set(TILES.map(t => t.ch));
export const MAX_W = 40, MAX_H = 24;
