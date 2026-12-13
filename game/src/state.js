// Battle state: one object the rules mutate and the renderer reads.

import { makeRoster } from './units.js';
import { mulberry32 } from './rng.js';

export function createState(seed = 1) {
  return {
    seed,
    rng: mulberry32(seed * 2654435761),
    turn: 1,
    phase: 'player', // player | enemy | won | lost
    units: makeRoster(),
    cursor: { x: 2, y: 4 },
    selected: null,
    mode: 'idle', // idle | move | action
    reach: null,
    threat: null,
    strikeable: [],
    healable: [],
    pathPreview: null,
    pathCost: 0,
    aoePreview: null,
    forecast: null,
    actions: [],
    actionRects: [],
    origin: null, // where the selected unit stood before moving
    log: [],
    floats: [],
    banner: null,
    bannerUntil: 0,
    showDeploy: false,
    shotFreeze: false,
    animating: false,
    seized: false,
    loseReason: '',
    stats: { kills: 0, damage: 0, healing: 0 },
  };
}

export function logLine(state, text, kind = 'info') {
  state.log.push({ text, kind });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export function addFloat(state, x, y, text, color, now) {
  state.floats.push({ x, y, text, color, born: now });
  if (state.floats.length > 24) state.floats.splice(0, state.floats.length - 24);
}
