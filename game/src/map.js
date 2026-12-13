// The battlefield: one river ford at dusk, 12 by 9 tiles.
// The Ashen Company holds the east bank and the little fort above the road;
// the Emberline wardens come up the west road to rout them or seize the gate.

export const COLS = 12;
export const ROWS = 9;

// cost: movement points to enter. def: damage soaked while standing there.
// avoid: hit-chance penalty for anyone attacking into the tile.
export const TERRAIN = {
  '.': { id: 'plain',  name: 'Meadow',    cost: 1,        def: 0, avoid: 0,  note: 'Open ground. No cover.' },
  '=': { id: 'road',   name: 'Old Road',  cost: 1,        def: 0, avoid: 0,  note: 'Firm footing, no cover.' },
  'F': { id: 'forest', name: 'Pinewood',  cost: 2,        def: 2, avoid: 20, note: '+2 DEF, attackers -20% hit.' },
  'H': { id: 'hill',   name: 'High Hill', cost: 2,        def: 1, avoid: 10, note: '+1 DEF, +1 ATK from height.' },
  'R': { id: 'river',  name: 'River',     cost: Infinity, def: 0, avoid: 0,  note: 'Too deep to wade. Use the bridge.' },
  'B': { id: 'bridge', name: 'Stone Ford', cost: 1,       def: 0, avoid: 0,  note: 'The only crossing. A chokepoint.' },
  'C': { id: 'fort',   name: 'Fort Yard', cost: 1,        def: 3, avoid: 15, note: '+3 DEF behind the palisade.' },
  'G': { id: 'gate',   name: 'Fort Gate', cost: 1,        def: 3, avoid: 15, note: 'Seize this tile to win at once.' },
};

const MAP_ROWS = [
  '..F..HR..CCC',
  '.F...HR..GCC',
  '..F..FR.F...',
  '.H...=R..F..',
  '======B====.',
  '..F..=R..H..',
  '.F..H.R.F...',
  '...F..R.F.H.',
  '..H..FR..F..',
];

export function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

export function terrainChar(x, y) {
  return MAP_ROWS[y][x];
}

export function terrainAt(x, y) {
  return TERRAIN[MAP_ROWS[y][x]];
}

export function key(x, y) {
  return x + ',' + y;
}

export function parseKey(k) {
  const i = k.indexOf(',');
  return { x: Number(k.slice(0, i)), y: Number(k.slice(i + 1)) };
}

export const GATE = { x: 9, y: 1 };
export const BRIDGE = { x: 6, y: 4 };
